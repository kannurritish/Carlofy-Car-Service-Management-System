package com.carlofy.backend.service;

import com.carlofy.backend.dto.PickupOtpDtos;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ForbiddenException;
import com.carlofy.backend.exception.InvalidTransitionException;
import com.carlofy.backend.exception.ResourceNotFoundException;
import com.carlofy.backend.model.*;
import com.carlofy.backend.notification.OtpNotificationDispatcher;
import com.carlofy.backend.notification.OtpNotificationPayload;
import com.carlofy.backend.repository.OtpAuditLogRepository;
import com.carlofy.backend.repository.PickupOtpRepository;
import com.carlofy.backend.repository.ServiceRepository;
import com.carlofy.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class PickupOtpService {

    private final PickupOtpRepository pickupOtpRepository;
    private final OtpAuditLogRepository auditLogRepository;
    private final ServiceRepository serviceRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final OtpCryptoHelper cryptoHelper;
    private final OtpNotificationDispatcher notificationDispatcher;

    private final SecureRandom secureRandom = new SecureRandom();

    @Value("${app.otp.expiration-hours:24}")
    private int expirationHours = 24;

    @Value("${app.otp.max-attempts:5}")
    private int maxAttempts = 5;

    @Value("${app.otp.resend-cooldown-seconds:60}")
    private int resendCooldownSeconds = 60;

    @Transactional
    public PickupOtp generateAndSendOtp(
            ServiceRequest request,
            PickupOtp.OtpType type,
            Long actorId,
            String actorRole,
            String reasonDetail) {
        invalidateActiveOtps(request.getId(), type, actorId, actorRole,
                reasonDetail != null ? reasonDetail : "Superseded by newly generated OTP");

        String plainOtp = generateSixDigitOtp();
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime expiresAt = now.plusHours(expirationHours > 0 ? expirationHours : 24);

        PickupOtp otpEntity = PickupOtp.builder()
                .serviceRequest(request)
                .type(type)
                .otpHash(passwordEncoder.encode(plainOtp))
                .customerOtpEncrypted(cryptoHelper.encrypt(plainOtp))
                .expiresAt(expiresAt)
                .attempts(0)
                .maxAttempts(maxAttempts > 0 ? maxAttempts : 5)
                .verified(false)
                .invalidated(false)
                .lastSentAt(now)
                .createdAt(now)
                .build();

        PickupOtp saved = pickupOtpRepository.save(otpEntity);
        logAudit(request.getId(), saved.getId(), type.name(), "CREATED", actorId, actorRole, reasonDetail);

        String channel = dispatchToCustomer(request, type, plainOtp, expiresAt);
        logAudit(request.getId(), saved.getId(), type.name(), "SENT", actorId, actorRole,
                "Dispatched via " + channel);
        return saved;
    }

    @Transactional
    public void invalidateActiveOtps(
            Long requestId,
            PickupOtp.OtpType type,
            Long actorId,
            String actorRole,
            String details) {
        List<PickupOtp> active = type != null
                ? pickupOtpRepository.findByServiceRequestIdAndTypeAndVerifiedFalseAndInvalidatedFalse(requestId, type)
                : pickupOtpRepository.findByServiceRequestIdAndVerifiedFalseAndInvalidatedFalse(requestId);

        for (PickupOtp otp : active) {
            otp.setInvalidated(true);
            otp.setCustomerOtpEncrypted(null);
            pickupOtpRepository.save(otp);
            logAudit(requestId, otp.getId(), otp.getType().name(), "INVALIDATED", actorId, actorRole, details);
        }
    }

    @Transactional(noRollbackFor = {BadRequestException.class, InvalidTransitionException.class})
    public PickupOtp verifyOtp(
            ServiceRequest request,
            PickupOtp.OtpType expectedType,
            String rawOtp,
            User mechanic) {
        PickupOtp otpEntity = pickupOtpRepository
                .findTopByServiceRequestIdAndTypeAndInvalidatedFalseOrderByCreatedAtDescIdDesc(request.getId(), expectedType)
                .orElseThrow(() -> new BadRequestException("No active " + expectedType + " OTP found for this request."));

        if (Boolean.TRUE.equals(otpEntity.getVerified())) {
            throw new BadRequestException("This " + expectedType + " OTP has already been verified.");
        }

        int cap = otpEntity.getMaxAttempts() != null ? otpEntity.getMaxAttempts() : maxAttempts;
        if (otpEntity.getAttempts() >= cap) {
            logAudit(request.getId(), otpEntity.getId(), expectedType.name(), "FAILED",
                    mechanic.getId(), User.Role.MECHANIC.name(), "Attempt blocked because OTP is locked");
            throw new BadRequestException("Maximum " + cap + " wrong attempts reached. OTP verification is locked; ask admin to regenerate.");
        }

        LocalDateTime now = LocalDateTime.now();
        if (otpEntity.getExpiresAt().isBefore(now)) {
            logAudit(request.getId(), otpEntity.getId(), expectedType.name(), "EXPIRED",
                    mechanic.getId(), User.Role.MECHANIC.name(), "Verification attempted after expiry");
            throw new BadRequestException("This OTP has expired. Ask the customer to resend or admin to regenerate.");
        }

        String trimmed = rawOtp != null ? rawOtp.trim() : "";
        if (!passwordEncoder.matches(trimmed, otpEntity.getOtpHash())) {
            int nextAttempts = otpEntity.getAttempts() + 1;
            otpEntity.setAttempts(nextAttempts);
            if (nextAttempts >= cap) {
                otpEntity.setCustomerOtpEncrypted(null);
            }
            pickupOtpRepository.save(otpEntity);

            logAudit(request.getId(), otpEntity.getId(), expectedType.name(), "FAILED",
                    mechanic.getId(), User.Role.MECHANIC.name(),
                    "Wrong OTP entered (attempt " + nextAttempts + "/" + cap + ")");

            if (nextAttempts >= cap) {
                logAudit(request.getId(), otpEntity.getId(), expectedType.name(), "LOCKED",
                        mechanic.getId(), User.Role.MECHANIC.name(), "Locked after " + cap + " failed attempts");
                throw new BadRequestException("Incorrect OTP. Maximum " + cap + " attempts reached — verification is now LOCKED. Ask admin to regenerate OTP.");
            }
            throw new BadRequestException("Incorrect OTP. " + (cap - nextAttempts) + " attempt(s) remaining.");
        }

        otpEntity.setVerified(true);
        otpEntity.setVerifiedAt(now);
        otpEntity.setVerifiedBy(mechanic);
        otpEntity.setCustomerOtpEncrypted(null);
        PickupOtp saved = pickupOtpRepository.save(otpEntity);

        logAudit(request.getId(), saved.getId(), expectedType.name(), "VERIFIED",
                mechanic.getId(), User.Role.MECHANIC.name(), expectedType + " verified by " + mechanic.getName());
        return saved;
    }

    @Transactional(readOnly = true)
    public PickupOtpDtos.CustomerOtpResponse getOtpForCustomer(Long requestId, Long customerId) {
        ServiceRequest request = serviceRepository.findById(requestId)
                .orElseThrow(() -> new ResourceNotFoundException("Service request not found: " + requestId));
        if (request.getUser() == null || !request.getUser().getId().equals(customerId)) {
            throw new ForbiddenException("Only the customer who owns this request can view its OTP.");
        }
        if (!Boolean.TRUE.equals(request.getPickupRequired()) && !"PICKUP_DELIVERY".equalsIgnoreCase(request.getDropoffType())) {
            return PickupOtpDtos.CustomerOtpResponse.builder()
                    .requestId(requestId)
                    .type("NONE")
                    .status("NONE")
                    .resendCooldownSeconds(0L)
                    .build();
        }

        PickupOtp.OtpType targetType = resolveDisplayOtpType(request);
        if (targetType == null) {
            return PickupOtpDtos.CustomerOtpResponse.builder()
                    .requestId(requestId)
                    .type("NONE")
                    .status("NONE")
                    .resendCooldownSeconds(0L)
                    .build();
        }

        Optional<PickupOtp> opt = pickupOtpRepository
                .findTopByServiceRequestIdAndTypeAndInvalidatedFalseOrderByCreatedAtDescIdDesc(requestId, targetType);

        if (opt.isEmpty()) {
            return PickupOtpDtos.CustomerOtpResponse.builder()
                    .requestId(requestId)
                    .type(targetType.name())
                    .status("NONE")
                    .resendCooldownSeconds(0L)
                    .mechanicName(request.getMechanic() != null ? request.getMechanic().getName() : null)
                    .mechanicPhone(request.getMechanic() != null ? request.getMechanic().getPhone() : null)
                    .pickupWindow(formatWindow(request))
                    .build();
        }

        PickupOtp otp = opt.get();
        String derivedStatus = deriveStatus(otp);
        String plainOtp = "PENDING".equals(derivedStatus)
                ? cryptoHelper.decrypt(otp.getCustomerOtpEncrypted())
                : null;
        int cap = otp.getMaxAttempts() != null ? otp.getMaxAttempts() : maxAttempts;
        long cooldownRemaining = computeCooldownRemaining(otp);

        return PickupOtpDtos.CustomerOtpResponse.builder()
                .requestId(requestId)
                .type(otp.getType().name())
                .status(derivedStatus)
                .otp(plainOtp)
                .expiresAt(otp.getExpiresAt())
                .attempts(otp.getAttempts())
                .maxAttempts(cap)
                .attemptsRemaining(Math.max(0, cap - otp.getAttempts()))
                .resendCooldownSeconds(cooldownRemaining)
                .mechanicName(request.getMechanic() != null ? request.getMechanic().getName() : null)
                .mechanicPhone(request.getMechanic() != null ? request.getMechanic().getPhone() : null)
                .pickupWindow(formatWindow(request))
                .build();
    }

    @Transactional
    public PickupOtpDtos.CustomerOtpResponse resendOtpForCustomer(Long requestId, Long customerId) {
        ServiceRequest request = serviceRepository.findById(requestId)
                .orElseThrow(() -> new ResourceNotFoundException("Service request not found: " + requestId));
        if (request.getUser() == null || !request.getUser().getId().equals(customerId)) {
            throw new ForbiddenException("Only the customer who owns this request can resend its OTP.");
        }
        if (!Boolean.TRUE.equals(request.getPickupRequired())) {
            throw new BadRequestException("OTP is only used for Free Pickup & Delivery requests.");
        }

        PickupOtp.OtpType type = resolveActiveRequiredOtpType(request);
        if (type == null) {
            throw new InvalidTransitionException("No active OTP stage right now (current status: " + request.getStatus() + ").");
        }

        Optional<PickupOtp> opt = pickupOtpRepository
                .findTopByServiceRequestIdAndTypeAndInvalidatedFalseOrderByCreatedAtDescIdDesc(requestId, type);

        if (opt.isPresent()) {
            PickupOtp existing = opt.get();
            String status = deriveStatus(existing);
            if ("LOCKED".equals(status)) {
                throw new BadRequestException("OTP verification is locked after 5 wrong attempts. Please ask admin to regenerate OTP.");
            }
            if ("VERIFIED".equals(status)) {
                throw new BadRequestException("This OTP has already been verified.");
            }
            long wait = computeCooldownRemaining(existing);
            if (wait > 0) {
                throw new BadRequestException("Please wait " + wait + " seconds before requesting another OTP.");
            }

            if ("PENDING".equals(status)) {
                String plain = cryptoHelper.decrypt(existing.getCustomerOtpEncrypted());
                if (plain != null) {
                    existing.setLastSentAt(LocalDateTime.now());
                    pickupOtpRepository.save(existing);
                    String channel = dispatchToCustomer(request, type, plain, existing.getExpiresAt());
                    logAudit(requestId, existing.getId(), type.name(), "SENT",
                            customerId, User.Role.CUSTOMER.name(), "Customer resend via " + channel);
                    return getOtpForCustomer(requestId, customerId);
                }
            }
        }

        // Expired or missing -> issue fresh OTP
        generateAndSendOtp(request, type, customerId, User.Role.CUSTOMER.name(), "Customer requested fresh OTP resend");
        return getOtpForCustomer(requestId, customerId);
    }

    @Transactional
    public PickupOtpDtos.OtpStatusSummaryDto regenerateOtpByAdmin(Long requestId, Long adminId, String reason) {
        ServiceRequest request = serviceRepository.findById(requestId)
                .orElseThrow(() -> new ResourceNotFoundException("Service request not found: " + requestId));
        if (!Boolean.TRUE.equals(request.getPickupRequired())) {
            throw new BadRequestException("This service request does not require pickup/delivery OTP.");
        }

        PickupOtp.OtpType type = resolveActiveRequiredOtpType(request);
        if (type == null) {
            throw new InvalidTransitionException("OTP can only be regenerated after video verification (VIDEO_VERIFIED). Current status: " + request.getStatus());
        }

        PickupOtp saved = generateAndSendOtp(request, type, adminId, User.Role.ADMIN.name(),
                reason != null && !reason.isBlank() ? reason : "Regenerated by Admin");
        return toSummary(saved);
    }

    public PickupOtpDtos.OtpStatusSummaryDto getSummaryForRequest(ServiceRequest request) {
        if (request == null || (!Boolean.TRUE.equals(request.getPickupRequired()) && !"PICKUP_DELIVERY".equalsIgnoreCase(request.getDropoffType()))) {
            return PickupOtpDtos.OtpStatusSummaryDto.builder().type("NONE").status("NONE").build();
        }
        PickupOtp.OtpType type = resolveDisplayOtpType(request);
        if (type == null) {
            return PickupOtpDtos.OtpStatusSummaryDto.builder().type("NONE").status("NONE").build();
        }
        return pickupOtpRepository
                .findTopByServiceRequestIdAndTypeAndInvalidatedFalseOrderByCreatedAtDescIdDesc(request.getId(), type)
                .map(this::toSummary)
                .orElseGet(() -> PickupOtpDtos.OtpStatusSummaryDto.builder().type(type.name()).status("NONE").build());
    }

    public void attachOtpSummaries(List<ServiceRequest> requests) {
        if (requests == null) return;
        for (ServiceRequest sr : requests) {
            sr.setOtpSummary(getSummaryForRequest(sr));
        }
    }

    public void attachOtpSummary(ServiceRequest sr) {
        if (sr != null) {
            sr.setOtpSummary(getSummaryForRequest(sr));
        }
    }

    public List<OtpAuditLog> getAuditTrail(Long requestId) {
        return auditLogRepository.findByRequestIdOrderByCreatedAtDescIdDesc(requestId);
    }

    private PickupOtp.OtpType resolveActiveRequiredOtpType(ServiceRequest request) {
        String st = request.getStatus();
        if (ServiceStatus.VIDEO_VERIFIED.name().equals(st)) {
            return request.getPickedUpAt() == null ? PickupOtp.OtpType.PICKUP : PickupOtp.OtpType.DELIVERY;
        }
        return null;
    }

    private PickupOtp.OtpType resolveDisplayOtpType(ServiceRequest request) {
        String st = request.getStatus();
        if (ServiceStatus.OUT_FOR_DELIVERY.name().equals(st)
                || ServiceStatus.ON_THE_WAY_DELIVERY.name().equals(st)
                || ServiceStatus.ARRIVED_DELIVERY.name().equals(st)
                || ServiceStatus.DELIVERED.name().equals(st)
                || ServiceStatus.CLOSED.name().equals(st)) {
            return PickupOtp.OtpType.DELIVERY;
        }
        if (ServiceStatus.VIDEO_PENDING_VERIFICATION.name().equals(st)
                || ServiceStatus.VIDEO_VERIFIED.name().equals(st)
                || ServiceStatus.DISPUTED.name().equals(st)) {
            return request.getPickedUpAt() == null ? PickupOtp.OtpType.PICKUP : PickupOtp.OtpType.DELIVERY;
        }
        if (ServiceStatus.PICKUP_SCHEDULED.name().equals(st)
                || ServiceStatus.ON_THE_WAY_PICKUP.name().equals(st)
                || ServiceStatus.ARRIVED_PICKUP.name().equals(st)
                || ServiceStatus.PICKED_UP.name().equals(st)
                || ServiceStatus.INSPECTION.name().equals(st)
                || ServiceStatus.ESTIMATE_SENT.name().equals(st)
                || ServiceStatus.ESTIMATE_APPROVED.name().equals(st)
                || ServiceStatus.ESTIMATE_REJECTED.name().equals(st)
                || ServiceStatus.IN_PROGRESS.name().equals(st)
                || ServiceStatus.COMPLETED.name().equals(st)) {
            return PickupOtp.OtpType.PICKUP;
        }
        return null;
    }

    private PickupOtpDtos.OtpStatusSummaryDto toSummary(PickupOtp otp) {
        int cap = otp.getMaxAttempts() != null ? otp.getMaxAttempts() : maxAttempts;
        return PickupOtpDtos.OtpStatusSummaryDto.builder()
                .type(otp.getType().name())
                .status(deriveStatus(otp))
                .attempts(otp.getAttempts())
                .maxAttempts(cap)
                .attemptsRemaining(Math.max(0, cap - otp.getAttempts()))
                .expiresAt(otp.getExpiresAt())
                .verifiedAt(otp.getVerifiedAt())
                .build();
    }

    private String deriveStatus(PickupOtp otp) {
        if (Boolean.TRUE.equals(otp.getVerified())) return "VERIFIED";
        int cap = otp.getMaxAttempts() != null ? otp.getMaxAttempts() : maxAttempts;
        if (otp.getAttempts() != null && otp.getAttempts() >= cap) return "LOCKED";
        if (otp.getExpiresAt() != null && otp.getExpiresAt().isBefore(LocalDateTime.now())) return "EXPIRED";
        return "PENDING";
    }

    private long computeCooldownRemaining(PickupOtp otp) {
        if (otp.getLastSentAt() == null) return 0L;
        long elapsed = Duration.between(otp.getLastSentAt(), LocalDateTime.now()).getSeconds();
        long remaining = resendCooldownSeconds - elapsed;
        return Math.max(0L, remaining);
    }

    private String dispatchToCustomer(ServiceRequest request, PickupOtp.OtpType type, String plainOtp, LocalDateTime expiresAt) {
        User customer = request.getUser();
        User mechanic = request.getMechanic();
        String carLabel = request.getCar() != null
                ? request.getCar().getBrand() + " " + request.getCar().getModel() + " (" + request.getCar().getNumber() + ")"
                : "your vehicle";
        String address = type == PickupOtp.OtpType.PICKUP
                ? (request.getPickupAddressSnapshot() != null ? request.getPickupAddressSnapshot() : request.getPickupAddress())
                : (request.getDeliveryAddressSnapshot() != null ? request.getDeliveryAddressSnapshot() : request.getPickupAddressSnapshot());

        OtpNotificationPayload payload = OtpNotificationPayload.builder()
                .requestId(request.getId())
                .customerId(customer != null ? customer.getId() : null)
                .customerName(customer != null ? customer.getName() : "Customer")
                .customerEmail(customer != null ? customer.getEmail() : null)
                .customerPhone(customer != null ? customer.getPhone() : null)
                .vehicleLabel(carLabel)
                .otpType(type)
                .plainOtp(plainOtp)
                .expiresAt(expiresAt)
                .mechanicName(mechanic != null ? mechanic.getName() : "Assigned Mechanic")
                .mechanicPhone(mechanic != null ? mechanic.getPhone() : "N/A")
                .pickupWindow(formatWindow(request))
                .addressText(address)
                .build();

        return notificationDispatcher.dispatchOtp(customer, payload);
    }

    private String formatWindow(ServiceRequest request) {
        String date = request.getBookingDate() != null ? request.getBookingDate().toString() : "";
        String time = request.getBookingTime() != null ? request.getBookingTime() : "";
        return (date + " " + time).trim();
    }

    private String generateSixDigitOtp() {
        int num = secureRandom.nextInt(900000) + 100000;
        return String.valueOf(num);
    }

    public void logAudit(Long requestId, Long otpId, String otpType, String eventType, Long actorId, String actorRole, String details) {
        auditLogRepository.save(OtpAuditLog.builder()
                .requestId(requestId)
                .otpId(otpId)
                .otpType(otpType)
                .eventType(eventType)
                .actorId(actorId)
                .actorRole(actorRole)
                .details(details)
                .createdAt(LocalDateTime.now())
                .build());
    }
}
