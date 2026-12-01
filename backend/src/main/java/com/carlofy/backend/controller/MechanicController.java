package com.carlofy.backend.controller;

import com.carlofy.backend.dto.*;
import com.carlofy.backend.exception.ResourceNotFoundException;
import com.carlofy.backend.model.JobUpdate;
import com.carlofy.backend.model.Review;
import com.carlofy.backend.model.ServiceRequest;
import com.carlofy.backend.model.User;
import com.carlofy.backend.repository.ReviewRepository;
import com.carlofy.backend.repository.ServiceRepository;
import com.carlofy.backend.repository.UserRepository;
import com.carlofy.backend.security.CustomUserDetails;
import com.carlofy.backend.service.PaymentService;
import com.carlofy.backend.service.PickupOtpService;
import com.carlofy.backend.service.ServiceWorkflowService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/mechanic")
@PreAuthorize("hasRole('MECHANIC')")
@RequiredArgsConstructor
public class MechanicController {

    private final ServiceRepository serviceRepository;
    private final ServiceWorkflowService workflowService;
    private final PickupOtpService pickupOtpService;
    private final PaymentService paymentService;
    private final ReviewRepository reviewRepository;
    private final UserRepository userRepository;

    @GetMapping("/jobs")
    public List<ServiceRequest> getMyJobs(
            @RequestParam(required = false) String status,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        List<ServiceRequest> list = (StringUtils.hasText(status) && !"ALL".equalsIgnoreCase(status))
                ? serviceRepository.findByMechanicIdAndStatus(currentUser.getId(), status.toUpperCase())
                : serviceRepository.findByMechanicId(currentUser.getId());
        pickupOtpService.attachOtpSummaries(list);
        paymentService.attachPaymentSummaries(list);
        return list;
    }

    @GetMapping("/jobs/{id}")
    public ServiceJobDetailResponse getJobDetails(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return workflowService.getJobDetails(id, currentUser);
    }

    @RequestMapping(value = "/jobs/{id}/accept", method = {RequestMethod.POST, RequestMethod.PATCH})
    public ServiceRequest acceptAndStartJob(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return workflowService.acceptJob(id, currentUser.getId());
    }

    @PatchMapping("/jobs/{id}/decline")
    public ServiceRequest declineJob(
            @PathVariable Long id,
            @Valid @RequestBody PickupOtpDtos.ReasonRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return workflowService.declineJob(id, currentUser.getId(), payload.getReason());
    }

    @PostMapping("/jobs/{id}/verify-pickup-otp")
    public ServiceRequest verifyPickupOtp(
            @PathVariable Long id,
            @Valid @RequestBody PickupOtpDtos.VerifyOtpRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return workflowService.verifyPickupOtp(id, currentUser.getId(), payload.getOtp());
    }

    @PostMapping("/jobs/{id}/start-inspection")
    public ServiceRequest startInspectionAfterPickup(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return workflowService.startInspectionAfterPickup(id, currentUser.getId());
    }

    @PostMapping("/jobs/{id}/verify-delivery-otp")
    public ServiceRequest verifyDeliveryOtp(
            @PathVariable Long id,
            @Valid @RequestBody PickupOtpDtos.VerifyOtpRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return workflowService.verifyDeliveryOtp(id, currentUser.getId(), payload.getOtp());
    }

    @PostMapping("/jobs/{id}/handover")
    public ServiceRequest handoverSelfDropoff(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return workflowService.handoverSelfDropoff(id, currentUser.getId(), false);
    }

    @PostMapping("/jobs/{id}/customer-unavailable")
    public ServiceRequest markCustomerUnavailable(
            @PathVariable Long id,
            @Valid @RequestBody PickupOtpDtos.ReasonRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return workflowService.markCustomerUnavailable(id, currentUser.getId(), payload.getReason());
    }

    @PostMapping("/jobs/{id}/verify-fault")
    public ServiceRequest verifyFault(
            @PathVariable Long id,
            @Valid @RequestBody VerifyFaultRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return workflowService.verifyFault(id, currentUser.getId(), request);
    }

    @PostMapping("/jobs/{id}/estimate")
    public ServiceRequest sendEstimate(
            @PathVariable Long id,
            @Valid @RequestBody SendEstimateRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return workflowService.sendEstimate(id, currentUser.getId(), request);
    }

    @PostMapping("/jobs/{id}/start-repair")
    public ServiceRequest startRepair(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return workflowService.startRepairWork(id, currentUser.getId());
    }

    @PostMapping("/jobs/{id}/updates")
    public JobUpdate addJobUpdate(
            @PathVariable Long id,
            @Valid @RequestBody JobUpdateRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return workflowService.addJobUpdate(id, currentUser.getId(), request);
    }

    @PostMapping("/jobs/{id}/complete")
    public ServiceRequest completeJob(
            @PathVariable Long id,
            @Valid @RequestBody(required = false) CompleteJobRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return workflowService.completeJob(id, currentUser.getId(), request);
    }

    @GetMapping("/reviews")
    public List<Review> getMyReviews(@AuthenticationPrincipal CustomUserDetails currentUser) {
        return reviewRepository.findByMechanicIdOrderByCreatedAtDesc(currentUser.getId());
    }

    @PatchMapping("/availability")
    public ResponseEntity<AuthResponse.UserDto> updateAvailability(
            @RequestBody Map<String, Object> payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        User mechanic = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Mechanic not found"));
        if (payload.get("availability") instanceof Boolean available) {
            mechanic.setAvailability(available);
            mechanic.setIsAvailable(available);
        }
        if (payload.get("latitude") instanceof Number lat && payload.get("longitude") instanceof Number lng) {
            mechanic.setLastLatitude(lat.doubleValue());
            mechanic.setLastLongitude(lng.doubleValue());
            mechanic.setLastSeenAt(java.time.LocalDateTime.now());
        }
        userRepository.save(mechanic);
        return ResponseEntity.ok(AuthResponse.UserDto.fromUser(mechanic));
    }
}
