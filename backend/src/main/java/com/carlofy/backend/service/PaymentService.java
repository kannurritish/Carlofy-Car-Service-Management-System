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
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class PaymentService {

    /**
     * Single configurable UTR pattern: currently exactly 12 digits.
     * Can be relaxed to "^[A-Za-z0-9]{12,22}$" if alphanumeric references are needed.
     */
    public static final String UTR_REGEX = "^[0-9]{12}$";
    public static final Pattern UTR_PATTERN = Pattern.compile(UTR_REGEX);

    public static String validateAndNormalizeUtr(String rawUtr) {
        if (!StringUtils.hasText(rawUtr)) {
            throw new BadRequestException("UPI Reference / UTR is required for UPI payments.");
        }
        String trimmed = rawUtr.trim();
        if (!UTR_PATTERN.matcher(trimmed).matches()) {
            throw new BadRequestException("UPI Reference / UTR must be a valid 12-digit number.");
        }
        return trimmed;
    }

    private final PaymentRepository paymentRepository;
    private final PaymentSettingsRepository settingsRepository;
    private final ServiceRepository serviceRepository;
    private final UserRepository userRepository;
    private final NotificationRepository notificationRepository;
    private final JobUpdateRepository jobUpdateRepository;
    private final List<PaymentLinkSender> paymentLinkSenders;

    @Value("${app.payment.unpaid-delivered-alert-hours:24}")
    private int unpaidDeliveredAlertHours = 24;

    @Value("${app.payment.awaiting-confirmation-alert-hours:2}")
    private int awaitingConfirmationAlertHours = 2;

    public int getUnpaidDeliveredAlertHours() {
        return unpaidDeliveredAlertHours > 0 ? unpaidDeliveredAlertHours : 24;
    }

    public int getAwaitingConfirmationAlertHours() {
        return awaitingConfirmationAlertHours > 0 ? awaitingConfirmationAlertHours : 2;
    }

    @Transactional
    public PaymentSettings getOrCreateSettings() {
        return settingsRepository.findTopByOrderByIdAsc()
                .orElseGet(() -> settingsRepository.save(
                        PaymentSettings.builder()
                                .garageUpiId("carlofy@upi")
                                .garageName("Carlofy Garage")
                                .updatedAt(LocalDateTime.now())
                                .build()
                ));
    }

    @Transactional
    public PaymentSettings updateSettings(PaymentDtos.PaymentSettingsRequest req) {
        PaymentSettings settings = getOrCreateSettings();
        settings.setGarageUpiId(req.getGarageUpiId().trim());
        settings.setGarageName(req.getGarageName().trim());
        settings.setUpdatedAt(LocalDateTime.now());
        return settingsRepository.save(settings);
    }

    /**
     * Computes & locks finalAmount when a job reaches COMPLETED, and creates the initial PENDING Payment row.
     * Idempotent: if finalAmount is already set, it will never alter it.
     */
    @Transactional
    public Payment lockBillOnCompletion(ServiceRequest request) {
        if (request.getFinalAmount() == null) {
            double computed = computeBillTotal(request);
            request.setFinalAmount(computed);
            if (!"PAID".equalsIgnoreCase(request.getPaymentStatus())) {
                request.setPaymentStatus("PENDING");
            }
            serviceRepository.save(request);
        } else if (request.getPaymentStatus() == null) {
            request.setPaymentStatus("PENDING");
            serviceRepository.save(request);
        }

        Optional<Payment> existing = paymentRepository.findTopByServiceRequestIdOrderByCreatedAtDescIdDesc(request.getId());
        if (existing.isPresent()) {
            return existing.get();
        }

        Payment created = Payment.builder()
                .serviceRequest(request)
                .amount(request.getFinalAmount())
                .method(Payment.PaymentMethod.OTHER_UPI)
                .status(Payment.PaymentStatus.PENDING)
                .customerMarkedPaid(false)
                .createdAt(LocalDateTime.now())
                .build();
        return paymentRepository.save(created);
    }

    /**
     * Returns itemized bill. Strips garage UPI details when caller is CUSTOMER
     * (use getCustomerPaymentInfo for the authenticated customer checkout screen).
     */
    @Transactional
    public PaymentDtos.BillResponseDto getBill(Long requestId, CustomUserDetails actor) {
        ServiceRequest request = serviceRepository.findById(requestId)
                .orElseThrow(() -> new ResourceNotFoundException("Service request not found: " + requestId));

        assertCanViewBill(request, actor);

        if (isBillableStage(request.getStatus()) && request.getFinalAmount() == null) {
            lockBillOnCompletion(request);
        }

        boolean includeGarageUpi = "ADMIN".equals(actor.getRole()) || "MECHANIC".equals(actor.getRole());
        return buildBillResponse(request, includeGarageUpi);
    }

    /**
     * Customer Checkout payment-info payload (strictly owning customer only).
     * Never accepts an amount from the client; returns the locked server-side finalAmount
     * along with garage UPI settings so the phone browser can open the selected UPI app.
     */
    @Transactional
    public PaymentDtos.BillResponseDto getCustomerPaymentInfo(Long requestId, CustomUserDetails actor) {
        ServiceRequest request = serviceRepository.findById(requestId)
                .orElseThrow(() -> new ResourceNotFoundException("Service request not found: " + requestId));

        assertOwningCustomer(request, actor);

        if (!isBillableStage(request.getStatus())) {
            throw new InvalidTransitionException("Payment details are available once service is completed. Current status: " + request.getStatus());
        }

        if (request.getFinalAmount() == null) {
            lockBillOnCompletion(request);
        }

        return buildBillResponse(request, true);
    }

    private PaymentDtos.BillResponseDto buildBillResponse(ServiceRequest request, boolean includeGarageUpi) {
        List<PaymentDtos.BillLineItem> lineItems = buildLineItems(request);
        double packagesSubtotal = round2(lineItems.stream().mapToDouble(PaymentDtos.BillLineItem::getLineTotal).sum());

        double finalAmount = request.getFinalAmount() != null
                ? request.getFinalAmount()
                : computeBillTotal(request);

        double approvedExtraWork = 0.0;
        if (request.getEstimateStatus() == ServiceRequest.EstimateStatus.APPROVED
                && request.getItems() != null && !request.getItems().isEmpty()) {
            approvedExtraWork = Math.max(0.0, round2(finalAmount - packagesSubtotal));
        }

        Payment payment = paymentRepository.findTopByServiceRequestIdOrderByCreatedAtDescIdDesc(request.getId()).orElse(null);

        String garageUpiId = null;
        String garageName = null;
        if (includeGarageUpi) {
            PaymentSettings settings = getOrCreateSettings();
            garageUpiId = settings.getGarageUpiId();
            garageName = settings.getGarageName();
        }

        String vehicleLabel = request.getCar() != null
                ? (request.getCar().getBrand() + " " + request.getCar().getModel()).trim()
                : "Vehicle";

        return PaymentDtos.BillResponseDto.builder()
                .requestId(request.getId())
                .serviceType(request.getServiceType())
                .status(request.getStatus())
                .bookingDate(request.getBookingDate())
                .bookingTime(request.getBookingTime())
                .vehicleLabel(vehicleLabel)
                .vehiclePlate(request.getCar() != null ? request.getCar().getNumber() : null)
                .customerName(request.getUser() != null ? request.getUser().getName() : null)
                .customerPhone(request.getUser() != null ? request.getUser().getPhone() : null)
                .mechanicName(request.getMechanic() != null ? request.getMechanic().getName() : null)
                .mechanicPhone(request.getMechanic() != null ? request.getMechanic().getPhone() : null)
                .pickupRequired(Boolean.TRUE.equals(request.getPickupRequired()))
                .packages(lineItems)
                .packagesSubtotal(packagesSubtotal)
                .approvedExtraWork(approvedExtraWork)
                .extraWorkNote(request.getEstimateStatus() == ServiceRequest.EstimateStatus.APPROVED ? request.getTechnicianNotes() : null)
                .finalAmount(finalAmount)
                .amountLocked(request.getFinalAmount() != null)
                .garageUpiId(garageUpiId)
                .garageName(garageName)
                .payment(toSummaryDto(payment, request))
                .build();
    }

    /**
     * Mechanic or Admin requests payment from customer after delivery (pickup) or completion (self drop-off).
     * Marks payment status as REQUESTED and notifies the customer via in-app, SMS, and email channels.
     */
    @Transactional
    public PaymentDtos.SendPaymentLinkResponse requestPayment(Long requestId, CustomUserDetails actor) {
        ServiceRequest request = serviceRepository.findById(requestId)
                .orElseThrow(() -> new ResourceNotFoundException("Service request not found: " + requestId));

        User staffActor = userRepository.findById(actor.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        assertStaffCanCollect(request, actor);

        boolean pickupFlow = Boolean.TRUE.equals(request.getPickupRequired());
        boolean eligibleStage = pickupFlow
                ? ServiceStatus.DELIVERED.name().equals(request.getStatus())
                : ServiceStatus.COMPLETED.name().equals(request.getStatus());
        if (!eligibleStage) {
            String needed = pickupFlow ? ServiceStatus.DELIVERED.name() : ServiceStatus.COMPLETED.name();
            throw new InvalidTransitionException(
                    "Payment can only be requested once the request reaches " + needed + ". Current status: " + request.getStatus());
        }
        if (isRequestPaid(request)) {
            throw new BadRequestException("Payment is already confirmed as PAID for this request.");
        }

        Payment payment = lockBillOnCompletion(request);
        LocalDateTime now = LocalDateTime.now();
        if (payment.getStatus() != Payment.PaymentStatus.AWAITING_CONFIRMATION) {
            payment.setStatus(Payment.PaymentStatus.REQUESTED);
            request.setPaymentStatus(Payment.PaymentStatus.REQUESTED.name());
        }
        if (payment.getRequestedAt() == null) {
            payment.setRequestedAt(now);
        }
        paymentRepository.save(payment);
        serviceRepository.save(request);

        double finalAmount = request.getFinalAmount() != null ? request.getFinalAmount() : computeBillTotal(request);

        PaymentSettings settings = getOrCreateSettings();
        String amtFormatted = String.format(Locale.ENGLISH, "%.2f", finalAmount);
        String upiLink = "upi://pay?pa=" + urlEncode(settings.getGarageUpiId())
                + "&pn=" + urlEncode(settings.getGarageName())
                + "&am=" + amtFormatted
                + "&cu=INR"
                + "&tn=" + urlEncode("Carlofy-" + request.getId());

        String vehicleLabel = request.getCar() != null
                ? (request.getCar().getBrand() + " " + request.getCar().getModel()).trim()
                : "Vehicle";

        User customer = request.getUser();
        String whatsappLink = buildWhatsappShareUrl(
                customer != null ? customer.getPhone() : null,
                request.getId(),
                vehicleLabel,
                amtFormatted,
                settings.getGarageUpiId(),
                upiLink
        );

        PaymentLinkPayload payload = PaymentLinkPayload.builder()
                .requestId(request.getId())
                .vehicleLabel(vehicleLabel)
                .amount(finalAmount)
                .garageUpiId(settings.getGarageUpiId())
                .garageName(settings.getGarageName())
                .upiLink(upiLink)
                .whatsappLink(whatsappLink)
                .customerName(customer != null ? customer.getName() : null)
                .customerPhone(customer != null ? customer.getPhone() : null)
                .customerEmail(customer != null ? customer.getEmail() : null)
                .sentByName(staffActor.getName())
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

        jobUpdateRepository.save(JobUpdate.builder()
                .serviceRequest(request)
                .mechanic(request.getMechanic() != null ? request.getMechanic() : staffActor)
                .note(String.format("Payment of ₹%.0f requested from customer (%s).",
                        finalAmount, channels.isEmpty() ? "IN_APP" : String.join(", ", channels)))
                .statusAtUpdate(request.getStatus())
                .createdAt(now)
                .build());

        return PaymentDtos.SendPaymentLinkResponse.builder()
                .requestId(request.getId())
                .amount(finalAmount)
                .garageUpiId(settings.getGarageUpiId())
                .garageName(settings.getGarageName())
                .channelsNotified(channels)
                .whatsappLink(whatsappLink)
                .sentAt(now)
                .message("Payment request sent to customer.")
                .build();
    }

    @Transactional
    public PaymentDtos.SendPaymentLinkResponse sendPaymentLink(Long requestId, CustomUserDetails actor) {
        return requestPayment(requestId, actor);
    }

    /**
     * Owning customer claims they have paid via a UPI app or selected Cash.
     * Moves status to AWAITING_CONFIRMATION — NEVER marks PAID from the customer side.
     */
    @Transactional
    public PaymentDtos.PaymentSummaryDto claimPayment(
            Long requestId,
            CustomUserDetails actor,
            PaymentDtos.PaymentClaimRequest payload) {
        ServiceRequest request = serviceRepository.findById(requestId)
                .orElseThrow(() -> new ResourceNotFoundException("Service request not found: " + requestId));

        assertOwningCustomer(request, actor);

        if (!isBillableStage(request.getStatus())) {
            throw new InvalidTransitionException("Payment can only be claimed after service completion. Current status: " + request.getStatus());
        }
        if (isRequestPaid(request)) {
            throw new BadRequestException("This payment is already confirmed as PAID.");
        }
        if (payload == null || !StringUtils.hasText(payload.getMethod())) {
            throw new BadRequestException("Payment method is required (PHONEPE, PAYTM, GPAY, BHIM, OTHER_UPI, or CASH).");
        }

        Payment.PaymentMethod selectedMethod = parseMethod(payload.getMethod());
        String normalizedUtr = null;
        if (selectedMethod != Payment.PaymentMethod.CASH && StringUtils.hasText(payload.getUpiReference())) {
            normalizedUtr = payload.getUpiReference().trim();
            if (paymentRepository.existsByUpiReferenceIgnoreCaseAndServiceRequestIdNot(normalizedUtr, requestId)) {
                throw new BadRequestException("Duplicate UPI Reference: UTR '" + normalizedUtr + "' has already been used on another service request.");
            }
        }

        Payment payment = lockBillOnCompletion(request);
        if (payment.getStatus() == Payment.PaymentStatus.PAID) {
            throw new BadRequestException("This payment is already confirmed as PAID.");
        }

        LocalDateTime now = LocalDateTime.now();
        payment.setMethod(selectedMethod);
        payment.setUpiReference(normalizedUtr);
        payment.setStatus(Payment.PaymentStatus.AWAITING_CONFIRMATION);
        payment.setCustomerMarkedPaid(true);
        payment.setCustomerMarkedPaidAt(now);
        payment.setPaidClaimedAt(now);
        Payment saved = paymentRepository.save(payment);

        request.setPaymentStatus(Payment.PaymentStatus.AWAITING_CONFIRMATION.name());
        serviceRepository.save(request);

        String methodLabel = formatMethodLabel(selectedMethod);
        if (request.getMechanic() != null) {
            notificationRepository.save(Notification.builder()
                    .user(request.getMechanic())
                    .message(String.format("Customer claimed payment for SR-%d (₹%.0f via %s)%s. Please verify & confirm.",
                            request.getId(),
                            saved.getAmount(),
                            methodLabel,
                            normalizedUtr != null ? " • UTR: " + normalizedUtr : ""))
                    .createdAt(now)
                    .isRead(false)
                    .build());

            jobUpdateRepository.save(JobUpdate.builder()
                    .serviceRequest(request)
                    .mechanic(request.getMechanic())
                    .note(String.format("Customer submitted payment claim (%s%s) — awaiting confirmation.",
                            methodLabel, normalizedUtr != null ? ", UTR: " + normalizedUtr : ""))
                    .statusAtUpdate(request.getStatus())
                    .createdAt(now)
                    .build());
        }

        return toSummaryDto(saved, request);
    }

    @Transactional
    public PaymentDtos.PaymentSummaryDto confirmPayment(
            Long requestId,
            CustomUserDetails actor,
            PaymentDtos.ConfirmPaymentRequest payload) {
        ServiceRequest request = serviceRepository.findById(requestId)
                .orElseThrow(() -> new ResourceNotFoundException("Service request not found: " + requestId));

        User confimer = userRepository.findById(actor.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        assertStaffCanCollect(request, actor);

        if (!isBillableStage(request.getStatus())) {
            throw new InvalidTransitionException("Cannot confirm payment before service completion. Current status: " + request.getStatus());
        }

        Payment payment = lockBillOnCompletion(request);
        if (payment.getStatus() == Payment.PaymentStatus.PAID) {
            return toSummaryDto(payment, request);
        }

        Payment.PaymentMethod selectedMethod;
        if (payload != null && StringUtils.hasText(payload.getMethod())) {
            selectedMethod = parseMethod(payload.getMethod());
        } else if (payment.getStatus() == Payment.PaymentStatus.AWAITING_CONFIRMATION && payment.getMethod() != null) {
            selectedMethod = payment.getMethod();
        } else {
            throw new BadRequestException("Payment method is required (PHONEPE, PAYTM, GPAY, BHIM, OTHER_UPI, or CASH).");
        }

        String normalizedUtr = null;
        if (selectedMethod != Payment.PaymentMethod.CASH) {
            String rawUtr = (payload != null && StringUtils.hasText(payload.getUpiReference()))
                    ? payload.getUpiReference()
                    : payment.getUpiReference();

            normalizedUtr = validateAndNormalizeUtr(rawUtr);
            if (paymentRepository.existsByUpiReferenceIgnoreCaseAndIdNot(normalizedUtr, payment.getId())) {
                throw new BadRequestException("Duplicate UPI Reference: UTR '" + normalizedUtr + "' has already been used on another payment.");
            }
        }

        payment.setMethod(selectedMethod);
        payment.setUpiReference(normalizedUtr);

        LocalDateTime now = LocalDateTime.now();
        payment.setStatus(Payment.PaymentStatus.PAID);
        payment.setConfirmedBy(confimer);
        payment.setConfirmedAt(now);
        Payment saved = paymentRepository.save(payment);

        request.setPaymentStatus("PAID");

        // Close automatically once handover & delivery are complete (DELIVERED for pickup, COMPLETED for self drop-off)
        boolean pickupFlow = Boolean.TRUE.equals(request.getPickupRequired());
        if ((pickupFlow && ServiceStatus.DELIVERED.name().equals(request.getStatus()))
                || (!pickupFlow && ServiceStatus.COMPLETED.name().equals(request.getStatus()))) {
            request.setStatus(ServiceStatus.CLOSED.name());
        }
        serviceRepository.save(request);

        String methodLabel = formatMethodLabel(saved.getMethod());
        String confirmMsg = String.format("Payment received: ₹%.0f via %s (confirmed by %s)%s.",
                saved.getAmount(),
                methodLabel,
                confimer.getName(),
                StringUtils.hasText(saved.getUpiReference()) ? ", UTR: " + saved.getUpiReference() : "");

        jobUpdateRepository.save(JobUpdate.builder()
                .serviceRequest(request)
                .mechanic(request.getMechanic() != null ? request.getMechanic() : confimer)
                .note(confirmMsg)
                .statusAtUpdate(request.getStatus())
                .createdAt(now)
                .build());

        if (request.getUser() != null) {
            notificationRepository.save(Notification.builder()
                    .user(request.getUser())
                    .message("Payment received for SR-" + request.getId() + " (₹" + Math.round(saved.getAmount()) + " via " + methodLabel + ").")
                    .createdAt(now)
                    .isRead(false)
                    .build());
        }

        return toSummaryDto(saved, request);
    }

    public boolean isRequestPaid(ServiceRequest request) {
        if (request == null) return false;
        if ("PAID".equalsIgnoreCase(request.getPaymentStatus())) return true;
        return paymentRepository.existsByServiceRequestIdAndStatus(request.getId(), Payment.PaymentStatus.PAID);
    }

    public boolean isDeliveredPaymentOverdue(ServiceRequest sr) {
        if (sr == null) return false;
        if (!ServiceStatus.DELIVERED.name().equals(sr.getStatus())) return false;
        if ("PAID".equalsIgnoreCase(sr.getPaymentStatus())) return false;
        if (sr.getDeliveredAt() == null) return false;
        return sr.getDeliveredAt().plusHours(getUnpaidDeliveredAlertHours()).isBefore(LocalDateTime.now());
    }

    public boolean isAwaitingConfirmationOverdue(Payment payment) {
        if (payment == null || payment.getStatus() != Payment.PaymentStatus.AWAITING_CONFIRMATION) return false;
        LocalDateTime claimed = payment.getPaidClaimedAt() != null
                ? payment.getPaidClaimedAt()
                : payment.getCustomerMarkedPaidAt();
        if (claimed == null) return false;
        return claimed.plusHours(getAwaitingConfirmationAlertHours()).isBefore(LocalDateTime.now());
    }

    public void attachPaymentSummaries(List<ServiceRequest> requests) {
        if (requests == null) return;
        for (ServiceRequest sr : requests) {
            attachPaymentSummary(sr);
        }
    }

    public void attachPaymentSummary(ServiceRequest sr) {
        if (sr == null) return;
        Payment payment = paymentRepository.findTopByServiceRequestIdOrderByCreatedAtDescIdDesc(sr.getId()).orElse(null);
        if (payment != null || sr.getFinalAmount() != null || isBillableStage(sr.getStatus())) {
            sr.setPaymentSummary(toSummaryDto(payment, sr));
        }
        sr.setPaymentOverdue(isDeliveredPaymentOverdue(sr));
    }

    @Transactional(readOnly = true)
    public List<PaymentDtos.AdminPaymentRowDto> getAdminPayments(String status, String method, LocalDate date) {
        Payment.PaymentStatus st = null;
        if (StringUtils.hasText(status) && !"ALL".equalsIgnoreCase(status)) {
            st = Payment.PaymentStatus.valueOf(status.trim().toUpperCase(Locale.ENGLISH));
        }
        Payment.PaymentMethod pm = null;
        if (StringUtils.hasText(method) && !"ALL".equalsIgnoreCase(method)) {
            pm = Payment.PaymentMethod.valueOf(method.trim().toUpperCase(Locale.ENGLISH));
        }
        LocalDateTime startDt = date != null ? date.atStartOfDay() : null;
        LocalDateTime endDt = date != null ? date.plusDays(1).atStartOfDay() : null;

        return paymentRepository.findFilteredForAdmin(st, pm, startDt, endDt).stream()
                .map(p -> {
                    ServiceRequest sr = p.getServiceRequest();
                    SosRequest sos = p.getSosRequest();
                    String vehicle = sr != null && sr.getCar() != null
                            ? (sr.getCar().getBrand() + " " + sr.getCar().getModel() + " (" + sr.getCar().getNumber() + ")").trim()
                            : (sos != null && sos.getVehicle() != null
                            ? (sos.getVehicle().getBrand() + " " + sos.getVehicle().getModel() + " (" + sos.getVehicle().getNumber() + ")").trim()
                            : "—");
                    String customerName = sr != null && sr.getUser() != null
                            ? sr.getUser().getName()
                            : (sos != null && sos.getCustomer() != null ? sos.getCustomer().getName() : "—");
                    String customerPhone = sr != null && sr.getUser() != null
                            ? sr.getUser().getPhone()
                            : (sos != null && sos.getCustomer() != null ? sos.getCustomer().getPhone() : null);
                    String serviceLabel = sr != null
                            ? sr.getServiceType()
                            : (sos != null && sos.getSosService() != null ? "SOS: " + sos.getSosService().getName() : "—");
                    String mechanicName = sr != null && sr.getMechanic() != null
                            ? sr.getMechanic().getName()
                            : (sos != null && sos.getAssignedMechanic() != null ? sos.getAssignedMechanic().getName() : "—");
                    return PaymentDtos.AdminPaymentRowDto.builder()
                            .id(p.getId())
                            .requestId(sr != null ? sr.getId() : (sos != null ? sos.getId() : null))
                            .customerName(customerName)
                            .customerPhone(customerPhone)
                            .vehicleLabel(vehicle)
                            .serviceType(serviceLabel)
                            .mechanicName(mechanicName)
                            .amount(p.getAmount())
                            .method(p.getMethod().name())
                            .status(p.getStatus().name())
                            .upiReference(p.getUpiReference())
                            .customerMarkedPaid(p.getCustomerMarkedPaid())
                            .requestedAt(p.getRequestedAt())
                            .paidClaimedAt(p.getPaidClaimedAt() != null ? p.getPaidClaimedAt() : p.getCustomerMarkedPaidAt())
                            .awaitingConfirmationOverdue(isAwaitingConfirmationOverdue(p))
                            .confirmedByName(p.getConfirmedBy() != null ? p.getConfirmedBy().getName() : null)
                            .confirmedByRole(p.getConfirmedBy() != null && p.getConfirmedBy().getRole() != null
                                    ? p.getConfirmedBy().getRole().name() : null)
                            .confirmedAt(p.getConfirmedAt())
                            .createdAt(p.getCreatedAt())
                            .build();
                })
                .toList();
    }

    private PaymentDtos.PaymentSummaryDto toSummaryDto(Payment payment, ServiceRequest sr) {
        if (payment == null) {
            String fallbackStatus = sr.getPaymentStatus() != null ? sr.getPaymentStatus().toUpperCase(Locale.ENGLISH) : "PENDING";
            if (!List.of("PENDING", "REQUESTED", "AWAITING_CONFIRMATION", "PAID").contains(fallbackStatus)) {
                fallbackStatus = "PENDING";
            }
            return PaymentDtos.PaymentSummaryDto.builder()
                    .amount(sr.getFinalAmount() != null ? sr.getFinalAmount() : computeBillTotal(sr))
                    .method(Payment.PaymentMethod.OTHER_UPI.name())
                    .status(fallbackStatus)
                    .customerMarkedPaid(false)
                    .awaitingConfirmationOverdue(false)
                    .build();
        }
        return PaymentDtos.PaymentSummaryDto.builder()
                .paymentId(payment.getId())
                .amount(payment.getAmount())
                .method(payment.getMethod().name())
                .status(payment.getStatus().name())
                .upiReference(payment.getUpiReference())
                .customerMarkedPaid(payment.getCustomerMarkedPaid())
                .customerMarkedPaidAt(payment.getCustomerMarkedPaidAt())
                .requestedAt(payment.getRequestedAt())
                .paidClaimedAt(payment.getPaidClaimedAt() != null ? payment.getPaidClaimedAt() : payment.getCustomerMarkedPaidAt())
                .awaitingConfirmationOverdue(isAwaitingConfirmationOverdue(payment))
                .confirmedByName(payment.getConfirmedBy() != null ? payment.getConfirmedBy().getName() : null)
                .confirmedByRole(payment.getConfirmedBy() != null && payment.getConfirmedBy().getRole() != null
                        ? payment.getConfirmedBy().getRole().name() : null)
                .confirmedAt(payment.getConfirmedAt())
                .createdAt(payment.getCreatedAt())
                .build();
    }

    private List<PaymentDtos.BillLineItem> buildLineItems(ServiceRequest request) {
        List<PaymentDtos.BillLineItem> lines = new ArrayList<>();
        if (request.getItems() != null && !request.getItems().isEmpty()) {
            for (ServiceRequestItem item : request.getItems()) {
                int qty = item.getQuantity() != null && item.getQuantity() > 0 ? item.getQuantity() : 1;
                double unit = item.getPriceAtBooking() != null ? item.getPriceAtBooking() : 0.0;
                lines.add(PaymentDtos.BillLineItem.builder()
                        .name(item.getServicePackage() != null ? item.getServicePackage().getName() : "Service Package")
                        .quantity(qty)
                        .unitPrice(unit)
                        .lineTotal(round2(unit * qty))
                        .build());
            }
        } else {
            double fallback = request.getCost() != null ? request.getCost() : 0.0;
            lines.add(PaymentDtos.BillLineItem.builder()
                    .name(request.getServiceType() != null ? request.getServiceType() : "Car Service")
                    .quantity(1)
                    .unitPrice(fallback)
                    .lineTotal(round2(fallback))
                    .build());
        }
        return lines;
    }

    private double computeBillTotal(ServiceRequest request) {
        double itemsSum = 0.0;
        if (request.getItems() != null && !request.getItems().isEmpty()) {
            for (ServiceRequestItem item : request.getItems()) {
                int qty = item.getQuantity() != null && item.getQuantity() > 0 ? item.getQuantity() : 1;
                double unit = item.getPriceAtBooking() != null ? item.getPriceAtBooking() : 0.0;
                itemsSum += unit * qty;
            }
        }
        if (request.getEstimateStatus() == ServiceRequest.EstimateStatus.APPROVED && request.getEstimateAmount() != null) {
            return round2(request.getEstimateAmount());
        }
        if (itemsSum > 0) {
            return round2(itemsSum);
        }
        return round2(request.getCost() != null ? request.getCost() : 0.0);
    }

    private boolean isBillableStage(String status) {
        return ServiceStatus.COMPLETED.name().equals(status)
                || ServiceStatus.OUT_FOR_DELIVERY.name().equals(status)
                || ServiceStatus.DELIVERED.name().equals(status)
                || ServiceStatus.CLOSED.name().equals(status);
    }

    private void assertCanViewBill(ServiceRequest request, CustomUserDetails actor) {
        if ("ADMIN".equals(actor.getRole())) return;
        if ("CUSTOMER".equals(actor.getRole()) && request.getUser() != null && request.getUser().getId().equals(actor.getId())) return;
        if ("MECHANIC".equals(actor.getRole()) && request.getMechanic() != null && request.getMechanic().getId().equals(actor.getId())) return;
        throw new ForbiddenException("You do not have permission to view this bill.");
    }

    private void assertOwningCustomer(ServiceRequest request, CustomUserDetails actor) {
        if (!"CUSTOMER".equals(actor.getRole())
                || request.getUser() == null
                || !request.getUser().getId().equals(actor.getId())) {
            throw new ForbiddenException("Only the owning customer can view checkout details or claim payment.");
        }
    }

    private void assertStaffCanCollect(ServiceRequest request, CustomUserDetails actor) {
        if ("ADMIN".equals(actor.getRole())) return;
        if ("MECHANIC".equals(actor.getRole())) {
            if (request.getMechanic() == null || !request.getMechanic().getId().equals(actor.getId())) {
                throw new ForbiddenException("Only the assigned mechanic or an admin can request or confirm payment.");
            }
            return;
        }
        throw new ForbiddenException("Only the assigned mechanic or an admin can perform this payment action.");
    }

    private Payment.PaymentMethod parseMethod(String rawMethod) {
        try {
            return Payment.PaymentMethod.valueOf(rawMethod.trim().toUpperCase(Locale.ENGLISH));
        } catch (IllegalArgumentException e) {
            throw new BadRequestException("Invalid payment method. Must be PHONEPE, PAYTM, GPAY, BHIM, OTHER_UPI, or CASH.");
        }
    }

    private String formatMethodLabel(Payment.PaymentMethod method) {
        if (method == null) return "UPI";
        return switch (method) {
            case PHONEPE -> "PhonePe";
            case PAYTM -> "Paytm";
            case GPAY -> "Google Pay";
            case BHIM -> "BHIM UPI";
            case OTHER_UPI -> "Other UPI";
            case CASH -> "Cash";
        };
    }

    private String buildWhatsappShareUrl(
            String phone,
            Long requestId,
            String vehicleLabel,
            String amtFormatted,
            String garageUpiId,
            String upiLink) {
        String text = String.format(
                "Carlofy Service Bill SR-%d (%s): Rs. %s. Pay via UPI (%s): %s",
                requestId, vehicleLabel, amtFormatted, garageUpiId, upiLink
        );
        if (!StringUtils.hasText(phone)) {
            return "https://wa.me/?text=" + urlEncode(text);
        }
        String digits = phone.replaceAll("[^0-9]", "");
        if (digits.length() == 10) {
            digits = "91" + digits;
        }
        return "https://wa.me/" + digits + "?text=" + urlEncode(text);
    }

    private String urlEncode(String val) {
        return URLEncoder.encode(val != null ? val : "", StandardCharsets.UTF_8).replace("+", "%20");
    }

    private double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}
