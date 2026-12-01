package com.carlofy.backend.controller;

import com.carlofy.backend.dto.CreateServiceRequestDto;
import com.carlofy.backend.dto.RescheduleDtos;
import com.carlofy.backend.model.ServiceRequest;
import com.carlofy.backend.security.CustomUserDetails;
import com.carlofy.backend.service.CustomerRescheduleRebookService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/customer")
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
public class CustomerRescheduleRebookController {

    private final CustomerRescheduleRebookService rescheduleRebookService;
    private final ServiceController serviceController;

    @GetMapping("/requests/{id}/reschedule-options")
    @PreAuthorize("hasRole('CUSTOMER')")
    public RescheduleDtos.RescheduleOptionsDto getRescheduleOptions(
            @PathVariable Long id,
            @RequestParam(required = false) String date,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        LocalDate parsedDate = (date != null && !date.isBlank()) ? LocalDate.parse(date.trim()) : null;
        return rescheduleRebookService.getRescheduleOptions(id, parsedDate, currentUser);
    }

    @PostMapping("/requests/{id}/reschedule")
    @PreAuthorize("hasRole('CUSTOMER')")
    public RescheduleDtos.RescheduleResponseDto rescheduleRequest(
            @PathVariable Long id,
            @RequestBody RescheduleDtos.RescheduleRequestDto payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return rescheduleRebookService.rescheduleRequest(id, payload, currentUser);
    }

    @GetMapping("/requests/{id}/rebook-draft")
    @PreAuthorize("hasRole('CUSTOMER')")
    public RescheduleDtos.RebookDraftDto getRebookDraft(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return rescheduleRebookService.getRebookDraft(id, currentUser);
    }

    @PostMapping("/service-requests")
    @PreAuthorize("hasRole('CUSTOMER')")
    public ServiceRequest createCustomerServiceRequest(
            @RequestBody CreateServiceRequestDto payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return serviceController.createRequest(payload, currentUser);
    }
}
