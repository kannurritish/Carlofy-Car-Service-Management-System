package com.carlofy.backend.controller;

import com.carlofy.backend.dto.PickupOtpDtos;
import com.carlofy.backend.model.ServiceRequest;
import com.carlofy.backend.security.CustomUserDetails;
import com.carlofy.backend.service.PickupOtpService;
import com.carlofy.backend.service.ServiceWorkflowService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/customer/requests")
@PreAuthorize("hasRole('CUSTOMER')")
@RequiredArgsConstructor
public class CustomerOtpController {

    private final PickupOtpService pickupOtpService;
    private final ServiceWorkflowService workflowService;

    @GetMapping("/{id}/otp")
    public PickupOtpDtos.CustomerOtpResponse getOtpForMyRequest(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return pickupOtpService.getOtpForCustomer(id, currentUser.getId());
    }

    @PostMapping("/{id}/resend-otp")
    public PickupOtpDtos.CustomerOtpResponse resendOtp(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return pickupOtpService.resendOtpForCustomer(id, currentUser.getId());
    }

    @PostMapping("/{id}/close")
    public ServiceRequest closeDeliveredRequest(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return workflowService.closeDeliveredJob(id, currentUser);
    }
}
