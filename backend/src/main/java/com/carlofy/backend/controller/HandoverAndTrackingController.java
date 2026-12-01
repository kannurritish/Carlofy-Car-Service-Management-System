package com.carlofy.backend.controller;

import com.carlofy.backend.dto.HandoverVideoDtos;
import com.carlofy.backend.dto.TrackingDtos;
import com.carlofy.backend.model.VideoVerification;
import com.carlofy.backend.security.CustomUserDetails;
import com.carlofy.backend.service.HandoverVideoService;
import com.carlofy.backend.service.TripTrackingService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
public class HandoverAndTrackingController {

    private final TripTrackingService trackingService;
    private final HandoverVideoService videoService;

    // ─── LIVE TRACKING ENDPOINTS ───────────────────────────────────────────────

    @PostMapping("/api/mechanic/jobs/{id}/trip/start")
    @PreAuthorize("hasRole('MECHANIC')")
    public ResponseEntity<TrackingDtos.TrackingSnapshotDto> startTrip(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(trackingService.startTrip(id, currentUser.getId()));
    }

    @PostMapping("/api/mechanic/jobs/{id}/trip/arrived")
    @PreAuthorize("hasRole('MECHANIC')")
    public ResponseEntity<TrackingDtos.TrackingSnapshotDto> arrivedTrip(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(trackingService.arrivedTrip(id, currentUser.getId()));
    }

    @PostMapping("/api/mechanic/location")
    @PreAuthorize("hasRole('MECHANIC')")
    public ResponseEntity<TrackingDtos.TrackingSnapshotDto> updateLocation(
            @Valid @RequestBody TrackingDtos.LocationUpdateRequest req,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(trackingService.recordLocation(currentUser.getId(), req));
    }

    @GetMapping("/api/customer/requests/{id}/tracking")
    @PreAuthorize("hasRole('CUSTOMER')")
    public ResponseEntity<TrackingDtos.TrackingSnapshotDto> getCustomerTracking(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(trackingService.getCustomerTracking(id, currentUser.getId()));
    }

    @GetMapping("/api/admin/tracking/active")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<TrackingDtos.TrackingSnapshotDto>> getAdminActiveTracking() {
        return ResponseEntity.ok(trackingService.getAdminActiveTracking());
    }

    // ─── CONDITION VIDEO ENDPOINTS ─────────────────────────────────────────────

    @PostMapping(value = "/api/mechanic/jobs/{id}/videos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('MECHANIC')")
    public ResponseEntity<HandoverVideoDtos.HandoverVideoDto> uploadHandoverVideo(
            @PathVariable Long id,
            @RequestPart("file") MultipartFile file,
            @RequestParam("durationSeconds") Integer durationSeconds,
            @RequestParam(value = "lat", required = false) Double lat,
            @RequestParam(value = "lng", required = false) Double lng,
            @RequestParam(value = "recordedAt", required = false) String recordedAt,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(videoService.uploadHandoverVideo(
                id, currentUser.getId(), file, durationSeconds, lat, lng, recordedAt));
    }

    @GetMapping("/api/handover-videos/{videoId}/signed-url")
    @PreAuthorize("hasAnyRole('CUSTOMER', 'MECHANIC', 'ADMIN')")
    public ResponseEntity<Map<String, String>> getSignedVideoUrl(
            @PathVariable Long videoId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        String url = videoService.getSignedVideoUrl(videoId, currentUser.getId(), currentUser.getRole());
        return ResponseEntity.ok(Map.of("signedUrl", url));
    }

    @GetMapping("/api/handover-videos/request/{requestId}")
    @PreAuthorize("hasAnyRole('CUSTOMER', 'MECHANIC', 'ADMIN')")
    public ResponseEntity<List<HandoverVideoDtos.HandoverVideoDto>> getVideosForRequest(
            @PathVariable Long requestId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(videoService.getVideosForRequest(
                requestId, currentUser.getId(), currentUser.getRole()));
    }

    @PostMapping("/api/customer/videos/{id}/verify")
    @PreAuthorize("hasRole('CUSTOMER')")
    public ResponseEntity<HandoverVideoDtos.HandoverVideoDto> verifyByCustomer(
            @PathVariable Long id,
            @Valid @RequestBody HandoverVideoDtos.VerifyVideoRequest req,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(videoService.verifyVideo(
                id, currentUser.getId(), VideoVerification.VerifierRole.CUSTOMER, req.getDecision(), req.getReason()));
    }

    @PostMapping("/api/admin/videos/{id}/verify")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<HandoverVideoDtos.HandoverVideoDto> verifyByAdmin(
            @PathVariable Long id,
            @Valid @RequestBody HandoverVideoDtos.VerifyVideoRequest req,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(videoService.verifyVideo(
                id, currentUser.getId(), VideoVerification.VerifierRole.ADMIN, req.getDecision(), req.getReason()));
    }

    @GetMapping("/api/admin/videos/queue")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<HandoverVideoDtos.HandoverVideoDto>> getAdminVideoQueue() {
        return ResponseEntity.ok(videoService.getAdminVerificationQueue());
    }

    @PostMapping("/api/admin/requests/{id}/dispute/resolve")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<HandoverVideoDtos.HandoverVideoDto> resolveDispute(
            @PathVariable Long id,
            @Valid @RequestBody HandoverVideoDtos.ResolveDisputeRequest req,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(videoService.resolveDispute(id, currentUser.getId(), req.getAction(), req.getReason()));
    }
}
