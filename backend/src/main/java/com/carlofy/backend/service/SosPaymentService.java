package com.carlofy.backend.service;

import com.carlofy.backend.dto.PaymentDtos;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ForbiddenException;
import com.carlofy.backend.exception.InvalidTransitionException;
import com.carlofy.backend.exception.ResourceNotFoundException;
import com.carlofy.backend.model.*;
import com.carlofy.backend.notification.PaymentLinkPayload;
import com.carlofy.backend.notification.PaymentLinkSender;
import com.carlofy.backend.repository.*;
import com.carlofy.backend.security.CustomUserDetails;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class SosPaymentService {

    private final SosRequestRepository sosRequestRepository;
    private final SosStatusHistoryRepository statusHistoryRepository;
    private final PaymentRepository paymentRepository;
    private final PaymentService paymentService;
    private final UserRepository userRepository;
    private final NotificationRepository notificationRepository;
    private final List<PaymentLinkSender> paymentLinkSenders;

    @Transactional
    public Payment lockSosBill(SosRequest sos) {
        double base = sos.getSosService() != null && sos.getSosService().getBasePrice() != null
                ? sos.getSosService().getBasePrice() : 0.0;
        double extra = Boolean.TRUE.equals(sos.getExtraWorkApproved()) && sos.getExtraWorkCost() != null
                ? sos.getExtraWorkCost() : 0.0;
        double total = round2(base + extra);

        if (sos.getFinalAmount() == null) {
            sos.setFinalAmount(total);
            if (!"PAID".equalsIgnoreCase(sos.getPaymentStatus())) {
                sos.setPaymentStatus("PENDING");
            }
            sosRequestRepository.save(sos);
        }

        return paymentRepository.findTopBySosRequestIdOrderByCreatedAtDescIdDesc(sos.getId())
                .orElseGet(() -> paymentRepository.save(Payment.builder()
                        .sosRequest(sos)
                        .amount(sos.getFinalAmount())
                        .method(Payment.PaymentMethod.OTHER_UPI)
                        .status(Payment.PaymentStatus.PENDING)
                        .customerMarkedPaid(false)
                        .createdAt(LocalDateTime.now())
                        .build()));
    }

    @Transactional
    public PaymentDtos.BillResponseDto getCustomerPaymentInfo(Long sosId, CustomUserDetails actor) {
        SosRequest sos = getSosOrThrow(sosId);
        if (!"CUSTOMER".equals(actor.getRole()) || !sos.getCustomer().getId().equals(actor.getId())) {
            throw new ForbiddenException("Only the owning customer can view SOS checkout details.");
        }
        if (!isBillable(sos.getStatus())) {
            throw new InvalidTransitionException("SOS payment is only available once status is COMPLETED. Current status: " + sos.getStatus());
        }
        lockSosBill(sos);
        return buildSosBillResponse(sos, true);
    }

    @Transactional
    public PaymentDtos.BillResponseDto getSharedBill(Long sosId, CustomUserDetails actor) {
        SosRequest sos = getSosOrThrow(sosId);
        assertCanView(sos, actor);
        if (isBillable(sos.getStatus()) && sos.getFinalAmount() == null) {
            lockSosBill(sos);
        }
        boolean includeUpi = "ADMIN".equals(actor.getRole()) || "MECHANIC".equals(actor.getRole()) || "CUSTOMER".equals(actor.getRole());
        return buildSosBillResponse(sos, includeUpi);
    }

    @Transactional
    public PaymentDtos.SendPaymentLinkResponse requestPayment(Long sosId, CustomUserDetails actor) {
        SosRequest sos = getSosOrThrow(sosId);
        assertStaffCanCollect(sos, actor);
        if (sos.getStatus() != SosStatus.COMPLETED) {
            throw new InvalidTransitionException("Payment can only be requested after SOS status is COMPLETED. Current: " + sos.getStatus());
        }
        if (isPaid(sos)) {
            throw new BadRequestException("SOS payment is already confirmed as PAID.");
        }

        User staff = userRepository.findById(actor.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        Payment payment = lockSosBill(sos);
        LocalDateTime now = LocalDateTime.now();
        if (payment.getStatus() != Payment.PaymentStatus.AWAITING_CONFIRMATION) {
            payment.setStatus(Payment.PaymentStatus.REQUESTED);
            sos.setPaymentStatus("REQUESTED");
        }
        if (payment.getRequestedAt() == null) {
            payment.setRequestedAt(now);
        }
        paymentRepository.save(payment);
        sosRequestRepository.save(sos);

        PaymentSettings settings = paymentService.getOrCreateSettings();
        double finalAmount = sos.getFinalAmount() != null ? sos.getFinalAmount() : payment.getAmount();
        String amtFormatted = String.format(Locale.ENGLISH, "%.2f", finalAmount);
        String upiLink = "upi://pay?pa=" + urlEncode(settings.getGarageUpiId())
                + "&pn=" + urlEncode(settings.getGarageName())
                + "&am=" + amtFormatted
                + "&cu=INR"
                + "&tn=" + urlEncode("Carlofy-SOS-" + sos.getId());

        String vehicleLabel = sos.getVehicle() != null
                ? (sos.getVehicle().getBrand() + " " + sos.getVehicle().getModel()).trim() : "Vehicle";
        User customer = sos.getCustomer();
        PaymentLinkPayload payload = PaymentLinkPayload.builder()
                .requestId(sos.getId())
                .vehicleLabel("SOS • " + vehicleLabel)
                .amount(finalAmount)
                .garageUpiId(settings.getGarageUpiId())
                .garageName(settings.getGarageName())
                .upiLink(upiLink)
                .customerName(customer.getName())
                .customerPhone(sos.getContactPhone())
                .customerEmail(customer.getEmail())
                .sentByName(staff.getName())
                .sentByRole(actor.getRole())
                .build();

        List<String> channels = new ArrayList<>();
        if (paymentLinkSenders != null) {
            for (PaymentLinkSender sender : paymentLinkSenders) {
                if (sender.isConfigured() && sender.sendPaymentLink(customer, payload)) {
                    channels.add(sender.channelName());
                }
            }
        }

        statusHistoryRepository.save(SosStatusHistory.builder()
                .sosRequest(sos)
                .status(sos.getStatus().name())
                .changedBy(staff)
                .changedAt(now)
                .note(String.format("Payment of ₹%.0f requested by %s.", finalAmount, staff.getName()))
                .build());

        return PaymentDtos.SendPaymentLinkResponse.builder()
                .requestId(sos.getId())
                .amount(finalAmount)
                .garageUpiId(settings.getGarageUpiId())
                .garageName(settings.getGarageName())
                .channelsNotified(channels)
                .sentAt(now)
                .message("SOS payment request sent to customer.")
                .build();
    }

    @Transactional
    public PaymentDtos.PaymentSummaryDto claimPayment(
            Long sosId, CustomUserDetails actor, PaymentDtos.PaymentClaimRequest payload) {
        SosRequest sos = getSosOrThrow(sosId);
        if (!"CUSTOMER".equals(actor.getRole()) || !sos.getCustomer().getId().equals(actor.getId())) {
            throw new ForbiddenException("Only the owning customer can submit SOS payment claim.");
        }
        if (!isBillable(sos.getStatus())) {
            throw new InvalidTransitionException("SOS payment cannot be claimed before completion.");
        }
        if (isPaid(sos)) {
            throw new BadRequestException("SOS payment is already PAID.");
        }
        if (payload == null || !StringUtils.hasText(payload.getMethod())) {
            throw new BadRequestException("Payment method is required.");
        }

        Payment.PaymentMethod method = parseMethod(payload.getMethod());
        Payment payment = lockSosBill(sos);

        String normalizedUtr = null;
        if (method != Payment.PaymentMethod.CASH && StringUtils.hasText(payload.getUpiReference())) {
            normalizedUtr = payload.getUpiReference().trim();
            if (paymentRepository.existsByUpiReferenceIgnoreCaseAndIdNot(normalizedUtr, payment.getId())) {
                throw new BadRequestException("Duplicate UPI Reference: UTR '" + normalizedUtr + "' has already been used.");
            }
        }

        LocalDateTime now = LocalDateTime.now();
        payment.setMethod(method);
        payment.setUpiReference(normalizedUtr);
        payment.setStatus(Payment.PaymentStatus.AWAITING_CONFIRMATION);
        payment.setCustomerMarkedPaid(true);
        payment.setCustomerMarkedPaidAt(now);
        payment.setPaidClaimedAt(now);
        Payment saved = paymentRepository.save(payment);

        sos.setPaymentStatus("AWAITING_CONFIRMATION");
        sosRequestRepository.save(sos);

        if (sos.getAssignedMechanic() != null) {
            notificationRepository.save(Notification.builder()
                    .user(sos.getAssignedMechanic())
                    .message(String.format("Customer claimed SOS-%d payment (₹%.0f via %s). Confirm after verifying.",
                            sos.getId(), saved.getAmount(), method.name()))
                    .createdAt(now)
                    .isRead(false)
                    .build());
        }

        return toSummaryDto(saved, sos);
    }

    @Transactional
    public PaymentDtos.PaymentSummaryDto confirmPayment(
            Long sosId, CustomUserDetails actor, PaymentDtos.ConfirmPaymentRequest payload) {
        SosRequest sos = getSosOrThrow(sosId);
        assertStaffCanCollect(sos, actor);
        if (!isBillable(sos.getStatus())) {
            throw new InvalidTransitionException("Cannot confirm payment before SOS job is COMPLETED.");
        }
        Payment payment = lockSosBill(sos);
        if (payment.getStatus() == Payment.PaymentStatus.PAID) {
            return toSummaryDto(payment, sos);
        }

        Payment.PaymentMethod method = (payload != null && StringUtils.hasText(payload.getMethod()))
                ? parseMethod(payload.getMethod())
                : (payment.getMethod() != null ? payment.getMethod() : Payment.PaymentMethod.OTHER_UPI);

        String normalizedUtr = null;
        if (method != Payment.PaymentMethod.CASH) {
            String raw = (payload != null && StringUtils.hasText(payload.getUpiReference()))
                    ? payload.getUpiReference() : payment.getUpiReference();
            normalizedUtr = PaymentService.validateAndNormalizeUtr(raw);
            if (paymentRepository.existsByUpiReferenceIgnoreCaseAndIdNot(normalizedUtr, payment.getId())) {
                throw new BadRequestException("Duplicate UPI Reference: UTR '" + normalizedUtr + "' has already been used on another payment.");
            }
        }

        User confirmer = userRepository.findById(actor.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        LocalDateTime now = LocalDateTime.now();
        payment.setMethod(method);
        payment.setUpiReference(normalizedUtr);
        payment.setStatus(Payment.PaymentStatus.PAID);
        payment.setConfirmedBy(confirmer);
        payment.setConfirmedAt(now);
        Payment saved = paymentRepository.save(payment);

        sos.setPaymentStatus("PAID");
        sos.setStatus(SosStatus.CLOSED);
        sosRequestRepository.save(sos);

        statusHistoryRepository.save(SosStatusHistory.builder()
                .sosRequest(sos)
                .status(SosStatus.CLOSED.name())
                .changedBy(confirmer)
                .changedAt(now)
                .note(String.format("Payment confirmed (₹%.0f via %s) by %s; SOS closed.",
                        saved.getAmount(), method.name(), confirmer.getName()))
                .build());

        notificationRepository.save(Notification.builder()
                .user(sos.getCustomer())
                .message("Payment confirmed for SOS-" + sos.getId() + " (₹" + Math.round(saved.getAmount()) + "). Case closed.")
                .createdAt(now)
                .isRead(false)
                .build());

        return toSummaryDto(saved, sos);
    }

    public PaymentDtos.PaymentSummaryDto getSummaryForSos(SosRequest sos) {
        if (sos == null) return null;
        Payment p = paymentRepository.findTopBySosRequestIdOrderByCreatedAtDescIdDesc(sos.getId()).orElse(null);
        if (p == null && !isBillable(sos.getStatus())) return null;
        return toSummaryDto(p, sos);
    }

    public boolean isPaid(SosRequest sos) {
        if (sos == null) return false;
        if ("PAID".equalsIgnoreCase(sos.getPaymentStatus())) return true;
        return paymentRepository.existsBySosRequestIdAndStatus(sos.getId(), Payment.PaymentStatus.PAID);
    }

    private PaymentDtos.BillResponseDto buildSosBillResponse(SosRequest sos, boolean includeGarageUpi) {
        double base = sos.getSosService() != null && sos.getSosService().getBasePrice() != null
                ? sos.getSosService().getBasePrice() : 0.0;
        double extra = Boolean.TRUE.equals(sos.getExtraWorkApproved()) && sos.getExtraWorkCost() != null
                ? sos.getExtraWorkCost() : 0.0;
        double finalAmount = sos.getFinalAmount() != null ? sos.getFinalAmount() : round2(base + extra);

        List<PaymentDtos.BillLineItem> lineItems = List.of(
                PaymentDtos.BillLineItem.builder()
                        .name("SOS: " + (sos.getSosService() != null ? sos.getSosService().getName() : "Emergency Assistance"))
                        .quantity(1)
                        .unitPrice(base)
                        .lineTotal(round2(base))
                        .build()
        );

        Payment payment = paymentRepository.findTopBySosRequestIdOrderByCreatedAtDescIdDesc(sos.getId()).orElse(null);
        String garageUpiId = null;
        String garageName = null;
        if (includeGarageUpi) {
            PaymentSettings s = paymentService.getOrCreateSettings();
            garageUpiId = s.getGarageUpiId();
            garageName = s.getGarageName();
        }

        String vehicleLabel = sos.getVehicle() != null
                ? (sos.getVehicle().getBrand() + " " + sos.getVehicle().getModel()).trim() : "Vehicle";

        return PaymentDtos.BillResponseDto.builder()
                .requestId(sos.getId())
                .serviceType("SOS: " + (sos.getSosService() != null ? sos.getSosService().getName() : "Emergency"))
                .status(sos.getStatus().name())
                .bookingDate(sos.getCreatedAt().toLocalDate())
                .bookingTime(sos.getCallbackPreference())
                .vehicleLabel(vehicleLabel)
                .vehiclePlate(sos.getVehicle() != null ? sos.getVehicle().getNumber() : null)
                .customerName(sos.getCustomer().getName())
                .customerPhone(sos.getContactPhone())
                .mechanicName(sos.getAssignedMechanic() != null ? sos.getAssignedMechanic().getName() : null)
                .mechanicPhone(sos.getAssignedMechanic() != null ? sos.getAssignedMechanic().getPhone() : null)
                .pickupRequired(false)
                .packages(lineItems)
                .packagesSubtotal(round2(base))
                .approvedExtraWork(round2(extra))
                .extraWorkNote(Boolean.TRUE.equals(sos.getExtraWorkApproved()) ? sos.getExtraWorkDescription() : null)
                .finalAmount(finalAmount)
                .amountLocked(sos.getFinalAmount() != null)
                .garageUpiId(garageUpiId)
                .garageName(garageName)
                .payment(toSummaryDto(payment, sos))
                .build();
    }

    private PaymentDtos.PaymentSummaryDto toSummaryDto(Payment p, SosRequest sos) {
        if (p == null) {
            double base = sos.getSosService() != null && sos.getSosService().getBasePrice() != null
                    ? sos.getSosService().getBasePrice() : 0.0;
            double extra = Boolean.TRUE.equals(sos.getExtraWorkApproved()) && sos.getExtraWorkCost() != null
                    ? sos.getExtraWorkCost() : 0.0;
            return PaymentDtos.PaymentSummaryDto.builder()
                    .amount(sos.getFinalAmount() != null ? sos.getFinalAmount() : round2(base + extra))
                    .method(Payment.PaymentMethod.OTHER_UPI.name())
                    .status(StringUtils.hasText(sos.getPaymentStatus()) ? sos.getPaymentStatus() : "PENDING")
                    .customerMarkedPaid(false)
                    .awaitingConfirmationOverdue(false)
                    .build();
        }
        return PaymentDtos.PaymentSummaryDto.builder()
                .paymentId(p.getId())
                .amount(p.getAmount())
                .method(p.getMethod().name())
                .status(p.getStatus().name())
                .upiReference(p.getUpiReference())
                .customerMarkedPaid(p.getCustomerMarkedPaid())
                .customerMarkedPaidAt(p.getCustomerMarkedPaidAt())
                .requestedAt(p.getRequestedAt())
                .paidClaimedAt(p.getPaidClaimedAt())
                .awaitingConfirmationOverdue(paymentService.isAwaitingConfirmationOverdue(p))
                .confirmedByName(p.getConfirmedBy() != null ? p.getConfirmedBy().getName() : null)
                .confirmedByRole(p.getConfirmedBy() != null && p.getConfirmedBy().getRole() != null
                        ? p.getConfirmedBy().getRole().name() : null)
                .confirmedAt(p.getConfirmedAt())
                .createdAt(p.getCreatedAt())
                .build();
    }

    private SosRequest getSosOrThrow(Long id) {
        return sosRequestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("SOS request not found: " + id));
    }

    private boolean isBillable(SosStatus st) {
        return st == SosStatus.COMPLETED || st == SosStatus.CLOSED;
    }

    private void assertCanView(SosRequest sos, CustomUserDetails actor) {
        if ("ADMIN".equals(actor.getRole())) return;
        if ("CUSTOMER".equals(actor.getRole()) && sos.getCustomer().getId().equals(actor.getId())) return;
        if ("MECHANIC".equals(actor.getRole()) && sos.getAssignedMechanic() != null
                && sos.getAssignedMechanic().getId().equals(actor.getId())) return;
        throw new ForbiddenException("You do not have permission to view this SOS bill.");
    }

    private void assertStaffCanCollect(SosRequest sos, CustomUserDetails actor) {
        if ("ADMIN".equals(actor.getRole())) return;
        if ("MECHANIC".equals(actor.getRole()) && sos.getAssignedMechanic() != null
                && sos.getAssignedMechanic().getId().equals(actor.getId())) return;
        throw new ForbiddenException("Only the assigned mechanic or an admin can request or confirm SOS payment.");
    }

    private Payment.PaymentMethod parseMethod(String raw) {
        try {
            return Payment.PaymentMethod.valueOf(raw.trim().toUpperCase(Locale.ENGLISH));
        } catch (Exception e) {
            throw new BadRequestException("Invalid payment method.");
        }
    }

    private String urlEncode(String val) {
        return URLEncoder.encode(val != null ? val : "", StandardCharsets.UTF_8).replace("+", "%20");
    }

    private double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }
}
