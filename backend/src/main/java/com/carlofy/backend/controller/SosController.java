package com.carlofy.backend.controller;

import com.carlofy.backend.dto.PaymentDtos;
import com.carlofy.backend.dto.SosDtos;
import com.carlofy.backend.security.CustomUserDetails;
import com.carlofy.backend.service.SosPaymentService;
import com.carlofy.backend.service.SosService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

@RestController
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
public class SosController {

    private final SosService sosService;
    private final SosPaymentService sosPaymentService;

    // ------------------------------------------------------------------
    // Shared Catalog & Media
    // ------------------------------------------------------------------

    @GetMapping("/api/sos/services")
    @PreAuthorize("isAuthenticated()")
    public List<SosDtos.SosServiceDto> getActiveSosServices() {
        return sosService.listActiveServices();
    }

    @GetMapping("/api/sos/media/{filename}")
    public ResponseEntity<Resource> serveSosMedia(@PathVariable String filename) throws IOException {
        String signedUrl = sosService.getSignedMediaUrlIfRemote(filename);
        if (signedUrl != null) {
            return ResponseEntity.status(302)
                    .header("Location", signedUrl)
                    .build();
        }
        Path path = sosService.resolveMediaPath(filename);
        if (!Files.exists(path) || !Files.isRegularFile(path)) {
            return ResponseEntity.notFound().build();
        }
        String contentType = Files.probeContentType(path);
        MediaType mediaType = contentType != null ? MediaType.parseMediaType(contentType) : MediaType.APPLICATION_OCTET_STREAM;
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(7, TimeUnit.DAYS))
                .contentType(mediaType)
                .body(new FileSystemResource(path));
    }

    // ------------------------------------------------------------------
    // Customer Endpoints
    // ------------------------------------------------------------------

    @PostMapping(value = "/api/customer/sos-requests", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('CUSTOMER')")
    public SosDtos.SosRequestDto createSosRequest(
            @RequestParam Long vehicleId,
            @RequestParam Long sosServiceId,
            @RequestParam(required = false) Double latitude,
            @RequestParam(required = false) Double longitude,
            @RequestParam(required = false) String addressText,
            @RequestParam String contactPhone,
            @RequestParam(required = false) String callbackPreference,
            @RequestParam(required = false) String notes,
            @RequestParam(value = "files", required = false) List<MultipartFile> files,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosService.createCustomerSosRequest(
                vehicleId, sosServiceId, latitude, longitude, addressText,
                contactPhone, callbackPreference, notes, files, currentUser);
    }

    @GetMapping("/api/customer/sos-requests/my")
    @PreAuthorize("hasRole('CUSTOMER')")
    public List<SosDtos.SosRequestDto> getMySosRequests(@AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosService.getCustomerMyRequests(currentUser);
    }

    @GetMapping("/api/customer/sos-requests/{id}")
    @PreAuthorize("hasRole('CUSTOMER')")
    public SosDtos.SosRequestDto getCustomerSosRequest(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosService.getCustomerRequestById(id, currentUser);
    }

    @PatchMapping("/api/customer/sos-requests/{id}/cancel")
    @PreAuthorize("hasRole('CUSTOMER')")
    public SosDtos.SosRequestDto cancelCustomerSosRequest(
            @PathVariable Long id,
            @RequestBody(required = false) SosDtos.CancelRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosService.cancelCustomerRequest(id, payload != null ? payload.getReason() : null, currentUser);
    }

    @PostMapping("/api/customer/sos-requests/{id}/extra-work/approve")
    @PreAuthorize("hasRole('CUSTOMER')")
    public SosDtos.SosRequestDto approveExtraWork(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosService.decideExtraWork(id, true, currentUser);
    }

    @PostMapping("/api/customer/sos-requests/{id}/extra-work/reject")
    @PreAuthorize("hasRole('CUSTOMER')")
    public SosDtos.SosRequestDto rejectExtraWork(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosService.decideExtraWork(id, false, currentUser);
    }

    @GetMapping("/api/customer/sos-requests/{id}/payment-info")
    @PreAuthorize("hasRole('CUSTOMER')")
    public PaymentDtos.BillResponseDto getCustomerSosPaymentInfo(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosPaymentService.getCustomerPaymentInfo(id, currentUser);
    }

    @GetMapping("/api/customer/sos-requests/{id}/bill")
    @PreAuthorize("hasRole('CUSTOMER')")
    public PaymentDtos.BillResponseDto getCustomerSosBill(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosPaymentService.getSharedBill(id, currentUser);
    }

    @PostMapping("/api/customer/sos-requests/{id}/payment-claim")
    @PreAuthorize("hasRole('CUSTOMER')")
    public PaymentDtos.PaymentSummaryDto claimCustomerSosPayment(
            @PathVariable Long id,
            @Valid @RequestBody PaymentDtos.PaymentClaimRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosPaymentService.claimPayment(id, currentUser, payload);
    }

    // ------------------------------------------------------------------
    // Admin Endpoints (Dispatch + Pricing Control CRUD)
    // ------------------------------------------------------------------

    @GetMapping("/api/admin/sos-services")
    @PreAuthorize("hasRole('ADMIN')")
    public List<SosDtos.SosServiceDto> getAllSosServicesAdmin() {
        return sosService.listAllServicesForAdmin();
    }

    @PostMapping("/api/admin/sos-services")
    @PreAuthorize("hasRole('ADMIN')")
    public SosDtos.SosServiceDto createSosServiceAdmin(@RequestBody SosDtos.SosServiceSaveRequest req) {
        return sosService.createServiceAdmin(req);
    }

    @PutMapping("/api/admin/sos-services/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public SosDtos.SosServiceDto updateSosServiceAdmin(
            @PathVariable Long id,
            @RequestBody SosDtos.SosServiceSaveRequest req) {
        return sosService.updateServiceAdmin(id, req);
    }

    @PatchMapping("/api/admin/sos-services/{id}/toggle")
    @PreAuthorize("hasRole('ADMIN')")
    public SosDtos.SosServiceDto toggleSosServiceAdmin(@PathVariable Long id) {
        return sosService.toggleServiceActiveAdmin(id);
    }

    @GetMapping("/api/admin/sos-requests")
    @PreAuthorize("hasRole('ADMIN')")
    public SosDtos.AdminSosDashboardResponse getAdminSosRequests(
            @RequestParam(required = false) Long referenceSosId) {
        return sosService.getAdminDashboard(referenceSosId);
    }

    @PatchMapping("/api/admin/sos-requests/{id}/assign")
    @PreAuthorize("hasRole('ADMIN')")
    public SosDtos.SosRequestDto assignMechanic(
            @PathVariable Long id,
            @RequestBody SosDtos.AssignRequest req,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosService.assignMechanicAdmin(id, req.getMechanicId(), req.getEtaMinutes(),
                Boolean.TRUE.equals(req.getOverride()), currentUser);
    }

    @PostMapping("/api/admin/sos-requests/{id}/convert")
    @PreAuthorize("hasRole('ADMIN')")
    public SosDtos.ConvertToServiceResponse convertToNormalService(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosService.convertToNormalServiceRequest(id, currentUser);
    }

    @GetMapping("/api/admin/sos-requests/{id}/bill")
    @PreAuthorize("hasRole('ADMIN')")
    public PaymentDtos.BillResponseDto getAdminSosBill(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosPaymentService.getSharedBill(id, currentUser);
    }

    @PostMapping("/api/admin/sos-requests/{id}/request-payment")
    @PreAuthorize("hasRole('ADMIN')")
    public PaymentDtos.SendPaymentLinkResponse requestSosPaymentAdmin(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosPaymentService.requestPayment(id, currentUser);
    }

    @PostMapping("/api/admin/sos-requests/{id}/confirm-payment")
    @PreAuthorize("hasRole('ADMIN')")
    public PaymentDtos.PaymentSummaryDto confirmSosPaymentAdmin(
            @PathVariable Long id,
            @RequestBody(required = false) PaymentDtos.ConfirmPaymentRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosPaymentService.confirmPayment(id, currentUser, payload);
    }

    // ------------------------------------------------------------------
    // Mechanic Endpoints
    // ------------------------------------------------------------------

    @GetMapping("/api/mechanic/sos-requests")
    @PreAuthorize("hasRole('MECHANIC')")
    public List<SosDtos.SosRequestDto> getMechanicSosRequests(@AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosService.getMechanicRequests(currentUser);
    }

    @GetMapping("/api/mechanic/sos-requests/{id}")
    @PreAuthorize("hasRole('MECHANIC')")
    public SosDtos.SosRequestDto getMechanicSosRequest(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosService.getMechanicRequestById(id, currentUser);
    }

    @PatchMapping("/api/mechanic/sos-requests/{id}/accept")
    @PreAuthorize("hasRole('MECHANIC')")
    public SosDtos.SosRequestDto acceptSosJob(
            @PathVariable Long id,
            @RequestBody(required = false) SosDtos.AcceptRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosService.acceptMechanicJob(id, payload, currentUser);
    }

    @PatchMapping("/api/mechanic/sos-requests/{id}/decline")
    @PreAuthorize("hasRole('MECHANIC')")
    public SosDtos.SosRequestDto declineSosJob(
            @PathVariable Long id,
            @RequestBody SosDtos.DeclineRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosService.declineMechanicJob(id, payload != null ? payload.getReason() : null, currentUser);
    }

    @PatchMapping("/api/mechanic/sos-requests/{id}/status")
    @PreAuthorize("hasRole('MECHANIC')")
    public SosDtos.SosRequestDto updateSosStatus(
            @PathVariable Long id,
            @RequestBody SosDtos.StatusUpdateRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosService.updateMechanicStatus(id, payload, currentUser);
    }

    @PostMapping("/api/mechanic/sos-requests/{id}/extra-work")
    @PreAuthorize("hasRole('MECHANIC')")
    public SosDtos.SosRequestDto addSosExtraWork(
            @PathVariable Long id,
            @RequestBody SosDtos.ExtraWorkRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosService.addExtraWork(id, payload, currentUser);
    }

    @PostMapping(value = "/api/mechanic/sos-requests/{id}/media", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('MECHANIC')")
    public SosDtos.SosRequestDto uploadSosEvidenceMechanic(
            @PathVariable Long id,
            @RequestParam("file") MultipartFile file,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosService.uploadAdditionalMedia(id, file, currentUser);
    }

    @PatchMapping("/api/mechanic/location")
    @PreAuthorize("hasRole('MECHANIC')")
    public Map<String, Object> updateAvailabilityAndLocation(
            @RequestBody SosDtos.MechanicLocationAvailabilityRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosService.updateMechanicAvailabilityAndLocation(payload, currentUser);
    }

    @GetMapping("/api/mechanic/sos-requests/{id}/bill")
    @PreAuthorize("hasRole('MECHANIC')")
    public PaymentDtos.BillResponseDto getMechanicSosBill(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosPaymentService.getSharedBill(id, currentUser);
    }

    @PostMapping("/api/mechanic/sos-requests/{id}/request-payment")
    @PreAuthorize("hasRole('MECHANIC')")
    public PaymentDtos.SendPaymentLinkResponse requestSosPaymentMechanic(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosPaymentService.requestPayment(id, currentUser);
    }

    @PostMapping("/api/mechanic/sos-requests/{id}/confirm-payment")
    @PreAuthorize("hasRole('MECHANIC')")
    public PaymentDtos.PaymentSummaryDto confirmSosPaymentMechanic(
            @PathVariable Long id,
            @RequestBody(required = false) PaymentDtos.ConfirmPaymentRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return sosPaymentService.confirmPayment(id, currentUser, payload);
    }
}
