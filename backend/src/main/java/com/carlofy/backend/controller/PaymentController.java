package com.carlofy.backend.controller;

import com.carlofy.backend.dto.PaymentDtos;
import com.carlofy.backend.model.PaymentSettings;
import com.carlofy.backend.security.CustomUserDetails;
import com.carlofy.backend.service.PaymentService;
import com.carlofy.backend.service.ServiceWorkflowService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
public class PaymentController {

    private final PaymentService paymentService;
    private final ServiceWorkflowService workflowService;

    public PaymentController(PaymentService paymentService, ServiceWorkflowService workflowService) {
        this.paymentService = paymentService;
        this.workflowService = workflowService;
    }

    // Customer Checkout & Bill Endpoints
    @GetMapping("/api/customer/requests/{id}/payment-info")
    @PreAuthorize("hasRole('CUSTOMER')")
    public PaymentDtos.BillResponseDto getCustomerPaymentInfo(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return paymentService.getCustomerPaymentInfo(id, currentUser);
    }

    @PostMapping("/api/customer/requests/{id}/payment-claim")
    @PreAuthorize("hasRole('CUSTOMER')")
    public PaymentDtos.PaymentSummaryDto claimCustomerPayment(
            @PathVariable Long id,
            @Valid @RequestBody PaymentDtos.PaymentClaimRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return paymentService.claimPayment(id, currentUser, payload);
    }

    @GetMapping("/api/customer/requests/{id}/bill")
    @PreAuthorize("hasRole('CUSTOMER')")
    public PaymentDtos.BillResponseDto getCustomerBill(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return paymentService.getBill(id, currentUser);
    }

    // Shared authenticated bill lookup
    @GetMapping("/api/services/{id}/bill")
    @PreAuthorize("hasAnyRole('CUSTOMER', 'MECHANIC', 'ADMIN')")
    public PaymentDtos.BillResponseDto getSharedBill(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return paymentService.getBill(id, currentUser);
    }

    // Request Payment / Notify Customer (Assigned Mechanic or Admin)
    @PostMapping("/api/mechanic/requests/{id}/request-payment")
    @PreAuthorize("hasRole('MECHANIC')")
    public PaymentDtos.SendPaymentLinkResponse requestPaymentByMechanic(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return paymentService.requestPayment(id, currentUser);
    }

    @PostMapping("/api/admin/requests/{id}/request-payment")
    @PreAuthorize("hasRole('ADMIN')")
    public PaymentDtos.SendPaymentLinkResponse requestPaymentByAdmin(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return paymentService.requestPayment(id, currentUser);
    }

    @PostMapping("/api/mechanic/requests/{id}/send-payment-link")
    @PreAuthorize("hasRole('MECHANIC')")
    public PaymentDtos.SendPaymentLinkResponse sendPaymentLinkByMechanic(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return paymentService.requestPayment(id, currentUser);
    }

    @PostMapping("/api/admin/requests/{id}/send-payment-link")
    @PreAuthorize("hasRole('ADMIN')")
    public PaymentDtos.SendPaymentLinkResponse sendPaymentLinkByAdmin(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return paymentService.requestPayment(id, currentUser);
    }

    // Mechanic Payment Confirmation
    @PostMapping("/api/mechanic/requests/{id}/confirm-payment")
    @PreAuthorize("hasRole('MECHANIC')")
    public PaymentDtos.PaymentSummaryDto confirmPaymentByMechanic(
            @PathVariable Long id,
            @Valid @RequestBody(required = false) PaymentDtos.ConfirmPaymentRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return paymentService.confirmPayment(id, currentUser, payload);
    }

    // Admin Payment Confirmation, Payments List, CSV Export & Settings
    @PostMapping("/api/admin/requests/{id}/confirm-payment")
    @PreAuthorize("hasRole('ADMIN')")
    public PaymentDtos.PaymentSummaryDto confirmPaymentByAdmin(
            @PathVariable Long id,
            @Valid @RequestBody(required = false) PaymentDtos.ConfirmPaymentRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return paymentService.confirmPayment(id, currentUser, payload);
    }

    @PostMapping("/api/admin/requests/{id}/handover")
    @PreAuthorize("hasRole('ADMIN')")
    public com.carlofy.backend.model.ServiceRequest handoverSelfDropoffByAdmin(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return workflowService.handoverSelfDropoff(id, currentUser.getId(), true);
    }

    @GetMapping("/api/admin/settings/payment")
    @PreAuthorize("hasRole('ADMIN')")
    public PaymentSettings getPaymentSettings() {
        return paymentService.getOrCreateSettings();
    }

    @PutMapping("/api/admin/settings/payment")
    @PreAuthorize("hasRole('ADMIN')")
    public PaymentSettings updatePaymentSettings(@Valid @RequestBody PaymentDtos.PaymentSettingsRequest payload) {
        return paymentService.updateSettings(payload);
    }

    @GetMapping("/api/admin/payments")
    @PreAuthorize("hasRole('ADMIN')")
    public List<PaymentDtos.AdminPaymentRowDto> listPayments(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String method,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return paymentService.getAdminPayments(status, method, date);
    }

    @GetMapping("/api/admin/payments/export")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<String> exportPaymentsCsv(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String method,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        List<PaymentDtos.AdminPaymentRowDto> rows = paymentService.getAdminPayments(status, method, date);
        StringBuilder csv = new StringBuilder();
        csv.append("Payment ID,Request ID,Customer,Phone,Vehicle,Service,Mechanic,Amount (INR),Method,Status,UPI Reference,Requested At,Claimed At,Flagged Overdue,Confirmed By,Confirmed At,Created At\n");
        for (PaymentDtos.AdminPaymentRowDto r : rows) {
            csv.append(r.getId()).append(",")
               .append("SR-").append(r.getRequestId()).append(",")
               .append(csvEscape(r.getCustomerName())).append(",")
               .append(csvEscape(r.getCustomerPhone())).append(",")
               .append(csvEscape(r.getVehicleLabel())).append(",")
               .append(csvEscape(r.getServiceType())).append(",")
               .append(csvEscape(r.getMechanicName())).append(",")
               .append(r.getAmount() != null ? r.getAmount() : 0).append(",")
               .append(csvEscape(r.getMethod())).append(",")
               .append(csvEscape(r.getStatus())).append(",")
               .append(csvEscape(r.getUpiReference())).append(",")
               .append(r.getRequestedAt() != null ? r.getRequestedAt() : "").append(",")
               .append(r.getPaidClaimedAt() != null ? r.getPaidClaimedAt() : "").append(",")
               .append(Boolean.TRUE.equals(r.getAwaitingConfirmationOverdue()) ? "YES" : "NO").append(",")
               .append(csvEscape(r.getConfirmedByName())).append(",")
               .append(r.getConfirmedAt() != null ? r.getConfirmedAt() : "").append(",")
               .append(r.getCreatedAt() != null ? r.getCreatedAt() : "")
               .append("\n");
        }
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"carlofy-payments.csv\"")
                .contentType(MediaType.parseMediaType("text/csv"))
                .body(csv.toString());
    }

    private String csvEscape(String s) {
        if (s == null) {
            return "";
        }
        String escaped = s.replace("\"", "\"\"");
        return "\"" + escaped + "\"";
    }
}
