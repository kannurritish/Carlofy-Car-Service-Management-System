package com.carlofy.backend.service;

import com.carlofy.backend.dto.HandoverVideoDtos;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.InvalidTransitionException;
import com.carlofy.backend.exception.ResourceNotFoundException;
import com.carlofy.backend.exception.ForbiddenException;
import com.carlofy.backend.model.*;
import com.carlofy.backend.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class HandoverVideoService {

    private static final long MAX_VIDEO_BYTES = 50L * 1024 * 1024;
    private static final int MIN_DURATION_SECONDS = 30;
    private static final int MAX_DURATION_SECONDS = 120;

    private final HandoverVideoRepository handoverVideoRepository;
    private final VideoVerificationRepository verificationRepository;
    private final ServiceRepository serviceRepository;
    private final UserRepository userRepository;
    private final JobUpdateRepository jobUpdateRepository;
    private final NotificationRepository notificationRepository;
    private final PickupOtpService pickupOtpService;
    private final SupabaseStorageService supabaseStorageService;

    @Value("${app.video.retention-days:90}")
    private int retentionDays;

    @Value("${app.video.pending-alert-minutes:10}")
    private long pendingAlertMinutes;

    @Value("${app.video.max-distance-meters:500}")
    private double maxDistanceMeters;

    @Value("${app.video.max-rejections:2}")
    private int maxRejections;

    @Transactional
    public HandoverVideoDtos.HandoverVideoDto uploadHandoverVideo(
            Long requestId,
            Long mechanicId,
            MultipartFile file,
            Integer durationSeconds,
            Double lat,
            Double lng,
            String recordedAtIso
    ) {
        ServiceRequest request = getRequestOrThrow(requestId);
        assertAssignedMechanic(request, mechanicId);

        if (!Boolean.TRUE.equals(request.getPickupRequired())) {
            throw new InvalidTransitionException("Condition videos are only required for Pickup & Delivery requests.");
        }

        HandoverLeg leg = resolveUploadLeg(request.getStatus());

        if (file == null || file.isEmpty()) {
            throw new BadRequestException("Recorded video file is required.");
        }
        if (file.getSize() > MAX_VIDEO_BYTES) {
            throw new BadRequestException("Video exceeds 50 MB limit.");
        }
        String contentType = file.getContentType();
        if (!StringUtils.hasText(contentType) || !contentType.toLowerCase(Locale.ROOT).startsWith("video/")) {
            throw new BadRequestException("Only recorded video streams are allowed.");
        }
        if (durationSeconds == null || durationSeconds < MIN_DURATION_SECONDS || durationSeconds > MAX_DURATION_SECONDS) {
            throw new BadRequestException("Video duration must be between 30 seconds and 2 minutes.");
        }

        int nextAttempt = handoverVideoRepository
                .findTopByServiceRequestIdAndLegOrderByAttemptNoDesc(requestId, leg)
                .map(v -> v.getAttemptNo() + 1)
                .orElse(1);

        String ext = contentType.contains("mp4") ? "mp4" : "webm";
        String objectPath = String.format("handover-videos/sr-%d/%s/attempt-%d-%s.%s",
                requestId, leg.name().toLowerCase(Locale.ROOT), nextAttempt, UUID.randomUUID(), ext);

        try {
            supabaseStorageService.uploadPrivate(objectPath, file.getBytes(), contentType);
        } catch (BadRequestException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new BadRequestException("Failed to read uploaded video: " + ex.getMessage());
        }

        Double targetLat = leg == HandoverLeg.PICKUP
                ? request.getPickupLatitude()
                : (request.getDeliveryLatitude() != null ? request.getDeliveryLatitude() : request.getPickupLatitude());
        Double targetLng = leg == HandoverLeg.PICKUP
                ? request.getPickupLongitude()
                : (request.getDeliveryLongitude() != null ? request.getDeliveryLongitude() : request.getPickupLongitude());

        Double distanceMeters = null;
        boolean distanceWarning = false;
        if (lat != null && lng != null && targetLat != null && targetLng != null) {
            distanceMeters = haversineMeters(lat, lng, targetLat, targetLng);
            distanceWarning = distanceMeters > maxDistanceMeters;
        }

        LocalDateTime recordedAt = parseRecordedAt(recordedAtIso);
        LocalDateTime now = LocalDateTime.now();

        HandoverVideo saved = handoverVideoRepository.save(HandoverVideo.builder()
                .serviceRequest(request)
                .leg(leg)
                .mechanic(request.getMechanic())
                .fileUrl(objectPath)
                .durationSeconds(durationSeconds)
                .fileSize(file.getSize())
                .recordedAt(recordedAt)
                .latitude(lat)
                .longitude(lng)
                .distanceWarning(distanceWarning)
                .distanceMeters(distanceMeters)
                .attemptNo(nextAttempt)
                .status(HandoverVideo.VideoStatus.PENDING_VERIFICATION)
                .createdAt(now)
                .build());

        request.setStatus(ServiceStatus.VIDEO_PENDING_VERIFICATION.name());
        serviceRepository.save(request);

        jobUpdateRepository.save(JobUpdate.builder()
                .serviceRequest(request)
                .mechanic(request.getMechanic())
                .note(leg.name() + " condition video (attempt #" + nextAttempt + ") uploaded for customer and admin verification."
                        + (distanceWarning ? " [Distance warning: " + Math.round(distanceMeters) + "m from target address]" : ""))
                .statusAtUpdate(ServiceStatus.VIDEO_PENDING_VERIFICATION.name())
                .createdAt(now)
                .build());

        notifyUser(request.getUser(),
                "Your mechanic uploaded the " + leg.name().toLowerCase(Locale.ROOT)
                        + " condition video for SR-" + requestId + ". Please review and approve/reject it to unlock the OTP.");

        return toDto(saved, List.of(), true);
    }

    @Transactional
    public HandoverVideoDtos.HandoverVideoDto verifyVideo(
            Long videoId,
            Long verifierId,
            VideoVerification.VerifierRole role,
            String decisionStr,
            String reason
    ) {
        HandoverVideo video = handoverVideoRepository.findById(videoId)
                .orElseThrow(() -> new ResourceNotFoundException("Handover video not found: " + videoId));
        ServiceRequest request = video.getServiceRequest();

        if (role == VideoVerification.VerifierRole.CUSTOMER) {
            if (request.getUser() == null || !request.getUser().getId().equals(verifierId)) {
                throw new ForbiddenException("You are not authorized to verify this video.");
            }
        }

        VideoVerification.Decision decision;
        try {
            decision = VideoVerification.Decision.valueOf(decisionStr.trim().toUpperCase(Locale.ROOT));
        } catch (Exception ex) {
            throw new BadRequestException("Decision must be APPROVED or REJECTED.");
        }

        if (decision == VideoVerification.Decision.REJECTED && !StringUtils.hasText(reason)) {
            throw new BadRequestException("A reason is required when rejecting a condition video.");
        }

        if (video.getStatus() != HandoverVideo.VideoStatus.PENDING_VERIFICATION
                && video.getStatus() != HandoverVideo.VideoStatus.CONFLICT) {
            throw new InvalidTransitionException("Video is already finalized with status: " + video.getStatus());
        }

        User verifier = userRepository.findById(verifierId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + verifierId));

        VideoVerification existing = verificationRepository
                .findByHandoverVideoIdAndVerifierRole(videoId, role)
                .orElse(VideoVerification.builder()
                        .handoverVideo(video)
                        .verifierRole(role)
                        .build());

        existing.setVerifier(verifier);
        existing.setDecision(decision);
        existing.setReason(StringUtils.hasText(reason) ? reason.trim() : null);
        existing.setDecidedAt(LocalDateTime.now());
        verificationRepository.save(existing);

        List<VideoVerification> all = verificationRepository.findByHandoverVideoId(videoId);
        Optional<VideoVerification> customerDec = all.stream()
                .filter(v -> v.getVerifierRole() == VideoVerification.VerifierRole.CUSTOMER).findFirst();
        Optional<VideoVerification> adminDec = all.stream()
                .filter(v -> v.getVerifierRole() == VideoVerification.VerifierRole.ADMIN).findFirst();

        LocalDateTime now = LocalDateTime.now();

        if (customerDec.isPresent() && adminDec.isPresent()) {
            var c = customerDec.get().getDecision();
            var a = adminDec.get().getDecision();
            if (c == VideoVerification.Decision.APPROVED && a == VideoVerification.Decision.APPROVED) {
                finalizeApprovedVideo(video, request, verifierId, role.name(), now);
            } else if (c != a) {
                video.setStatus(HandoverVideo.VideoStatus.CONFLICT);
                handoverVideoRepository.save(video);
                request.setStatus(ServiceStatus.DISPUTED.name());
                serviceRepository.save(request);
                jobUpdateRepository.save(JobUpdate.builder()
                        .serviceRequest(request)
                        .mechanic(request.getMechanic())
                        .note(video.getLeg().name() + " video verification conflict between Customer and Admin. Escalated for Admin resolution.")
                        .statusAtUpdate(ServiceStatus.DISPUTED.name())
                        .createdAt(now)
                        .build());
            } else {
                handleVideoRejection(video, request, role.name() + ": " + reason, now);
            }
        } else if (decision == VideoVerification.Decision.REJECTED) {
            handleVideoRejection(video, request, role.name() + ": " + reason, now);
        }

        return toDto(video, verificationRepository.findByHandoverVideoId(videoId), true);
    }

    @Transactional
    public HandoverVideoDtos.HandoverVideoDto resolveDispute(
            Long requestId,
            Long adminId,
            String action,
            String reason
    ) {
        ServiceRequest request = getRequestOrThrow(requestId);
        if (!ServiceStatus.DISPUTED.name().equals(request.getStatus())) {
            throw new InvalidTransitionException("Request is not in DISPUTED status. Current status: " + request.getStatus());
        }
        HandoverLeg leg = request.getPickedUpAt() == null ? HandoverLeg.PICKUP : HandoverLeg.DELIVERY;
        HandoverVideo latest = handoverVideoRepository
                .findTopByServiceRequestIdAndLegOrderByAttemptNoDesc(requestId, leg)
                .orElseThrow(() -> new ResourceNotFoundException("No handover video found for SR-" + requestId));

        LocalDateTime now = LocalDateTime.now();
        String normalizedAction = action.trim().toUpperCase(Locale.ROOT);
        if ("APPROVE_AND_GENERATE_OTP".equals(normalizedAction)) {
            finalizeApprovedVideo(latest, request, adminId, User.Role.ADMIN.name(), now);
        } else if ("REQUIRE_RE_RECORD".equals(normalizedAction)) {
            latest.setStatus(HandoverVideo.VideoStatus.REJECTED);
            handoverVideoRepository.save(latest);
            String arrivedStatus = leg == HandoverLeg.PICKUP
                    ? ServiceStatus.ARRIVED_PICKUP.name()
                    : ServiceStatus.ARRIVED_DELIVERY.name();
            request.setStatus(arrivedStatus);
            serviceRepository.save(request);
            jobUpdateRepository.save(JobUpdate.builder()
                    .serviceRequest(request)
                    .mechanic(request.getMechanic())
                    .note("Admin resolved dispute: mechanic must record a new " + leg.name() + " video."
                            + (StringUtils.hasText(reason) ? " Note: " + reason : ""))
                    .statusAtUpdate(arrivedStatus)
                    .createdAt(now)
                    .build());
            notifyUser(request.getMechanic(), "Admin requested a fresh " + leg.name().toLowerCase(Locale.ROOT)
                    + " condition video for SR-" + requestId + ".");
        } else {
            throw new BadRequestException("Invalid dispute resolution action: " + action);
        }

        return toDto(latest, verificationRepository.findByHandoverVideoId(latest.getId()), true);
    }

    public String getSignedVideoUrl(Long videoId, Long userId, String role) {
        HandoverVideo video = handoverVideoRepository.findById(videoId)
                .orElseThrow(() -> new ResourceNotFoundException("Handover video not found: " + videoId));
        assertCanAccessRequest(video.getServiceRequest(), userId, role);
        return supabaseStorageService.createSignedUrl(video.getFileUrl());
    }

    public List<HandoverVideoDtos.HandoverVideoDto> getVideosForRequest(Long requestId, Long userId, String role) {
        ServiceRequest request = getRequestOrThrow(requestId);
        assertCanAccessRequest(request, userId, role);
        List<HandoverVideo> videos = handoverVideoRepository.findByServiceRequestIdOrderByLegAscAttemptNoDesc(requestId);
        if (videos.isEmpty()) return List.of();
        Map<Long, List<VideoVerification>> verMap = verificationRepository
                .findByHandoverVideoIdIn(videos.stream().map(HandoverVideo::getId).toList())
                .stream()
                .collect(Collectors.groupingBy(v -> v.getHandoverVideo().getId()));
        return videos.stream()
                .map(v -> toDto(v, verMap.getOrDefault(v.getId(), List.of()), true))
                .toList();
    }

    public List<HandoverVideoDtos.HandoverVideoDto> getAdminVerificationQueue() {
        List<HandoverVideo> videos = handoverVideoRepository.findByStatusInWithDetails(List.of(
                HandoverVideo.VideoStatus.PENDING_VERIFICATION,
                HandoverVideo.VideoStatus.CONFLICT,
                HandoverVideo.VideoStatus.DISPUTED
        ));
        if (videos.isEmpty()) return List.of();
        Map<Long, List<VideoVerification>> verMap = verificationRepository
                .findByHandoverVideoIdIn(videos.stream().map(HandoverVideo::getId).toList())
                .stream()
                .collect(Collectors.groupingBy(v -> v.getHandoverVideo().getId()));
        return videos.stream()
                .map(v -> toDto(v, verMap.getOrDefault(v.getId(), List.of()), true))
                .toList();
    }

    @Scheduled(cron = "0 0 3 * * *")
    @Transactional
    public void cleanupExpiredVideos() {
        LocalDateTime cutoff = LocalDateTime.now().minusDays(Math.max(1, retentionDays));
        List<HandoverVideo> expired = handoverVideoRepository.findExpiredForClosedRequests(cutoff);
        for (HandoverVideo video : expired) {
            supabaseStorageService.deletePrivate(video.getFileUrl());
            handoverVideoRepository.delete(video);
        }
    }

    private void finalizeApprovedVideo(
            HandoverVideo video,
            ServiceRequest request,
            Long actorId,
            String actorRole,
            LocalDateTime now
    ) {
        video.setStatus(HandoverVideo.VideoStatus.APPROVED);
        handoverVideoRepository.save(video);

        request.setStatus(ServiceStatus.VIDEO_VERIFIED.name());
        serviceRepository.save(request);

        PickupOtp.OtpType otpType = video.getLeg() == HandoverLeg.PICKUP
                ? PickupOtp.OtpType.PICKUP
                : PickupOtp.OtpType.DELIVERY;
        pickupOtpService.generateAndSendOtp(
                request, otpType, actorId, actorRole,
                "Generated after customer and admin verified " + video.getLeg().name() + " condition video");

        jobUpdateRepository.save(JobUpdate.builder()
                .serviceRequest(request)
                .mechanic(request.getMechanic())
                .note(video.getLeg().name() + " condition video verified by both Customer and Admin. " + otpType.name() + " OTP generated.")
                .statusAtUpdate(ServiceStatus.VIDEO_VERIFIED.name())
                .createdAt(now)
                .build());

        notifyUser(request.getUser(), video.getLeg().name() + " video verified for SR-" + request.getId() + "! Your 6-digit OTP is ready.");
        notifyUser(request.getMechanic(), video.getLeg().name() + " video verified for SR-" + request.getId() + ". Ask the customer for the 6-digit OTP.");
    }

    private void handleVideoRejection(HandoverVideo video, ServiceRequest request, String detail, LocalDateTime now) {
        video.setStatus(HandoverVideo.VideoStatus.REJECTED);
        handoverVideoRepository.save(video);

        long rejectedCount = handoverVideoRepository.countByServiceRequestIdAndLegAndStatus(
                request.getId(), video.getLeg(), HandoverVideo.VideoStatus.REJECTED);

        if (rejectedCount >= maxRejections) {
            video.setStatus(HandoverVideo.VideoStatus.DISPUTED);
            handoverVideoRepository.save(video);
            request.setStatus(ServiceStatus.DISPUTED.name());
            serviceRepository.save(request);

            jobUpdateRepository.save(JobUpdate.builder()
                    .serviceRequest(request)
                    .mechanic(request.getMechanic())
                    .note(video.getLeg().name() + " video rejected " + rejectedCount + " times (" + detail + "). Request marked DISPUTED for Admin.")
                    .statusAtUpdate(ServiceStatus.DISPUTED.name())
                    .createdAt(now)
                    .build());

            notifyUser(request.getUser(), "SR-" + request.getId() + " has been flagged for Admin dispute review after repeated video rejections.");
        } else {
            String arrivedStatus = video.getLeg() == HandoverLeg.PICKUP
                    ? ServiceStatus.ARRIVED_PICKUP.name()
                    : ServiceStatus.ARRIVED_DELIVERY.name();
            request.setStatus(arrivedStatus);
            serviceRepository.save(request);

            jobUpdateRepository.save(JobUpdate.builder()
                    .serviceRequest(request)
                    .mechanic(request.getMechanic())
                    .note(video.getLeg().name() + " video rejected (" + detail + "). Mechanic must record a new condition video.")
                    .statusAtUpdate(arrivedStatus)
                    .createdAt(now)
                    .build());

            notifyUser(request.getMechanic(), video.getLeg().name() + " video rejected for SR-" + request.getId() + ": " + detail + ". Please record a new video.");
        }
    }

    private HandoverLeg resolveUploadLeg(String status) {
        if (ServiceStatus.ARRIVED_PICKUP.name().equals(status)) {
            return HandoverLeg.PICKUP;
        }
        if (ServiceStatus.ARRIVED_DELIVERY.name().equals(status)) {
            return HandoverLeg.DELIVERY;
        }
        throw new InvalidTransitionException(
                "Condition video can only be uploaded after arriving (ARRIVED_PICKUP or ARRIVED_DELIVERY). Current status: " + status);
    }

    private HandoverVideoDtos.HandoverVideoDto toDto(
            HandoverVideo v,
            List<VideoVerification> verifications,
            boolean includeSignedUrl
    ) {
        String signedUrl = null;
        if (includeSignedUrl && supabaseStorageService.isConfigured()) {
            try {
                signedUrl = supabaseStorageService.createSignedUrl(v.getFileUrl());
            } catch (Exception ignored) {
                signedUrl = null;
            }
        }
        long waitMins = Duration.between(v.getCreatedAt(), LocalDateTime.now()).toMinutes();
        boolean waitingAlert = v.getStatus() == HandoverVideo.VideoStatus.PENDING_VERIFICATION && waitMins >= pendingAlertMinutes;

        List<HandoverVideoDtos.VerificationEntryDto> entries = verifications.stream()
                .map(ver -> HandoverVideoDtos.VerificationEntryDto.builder()
                        .verifierRole(ver.getVerifierRole().name())
                        .decision(ver.getDecision().name())
                        .reason(ver.getReason())
                        .verifierName(ver.getVerifier() != null ? ver.getVerifier().getName() : null)
                        .decidedAt(ver.getDecidedAt())
                        .build())
                .toList();

        String custDecision = entries.stream()
                .filter(e -> "CUSTOMER".equals(e.getVerifierRole()))
                .map(HandoverVideoDtos.VerificationEntryDto::getDecision)
                .findFirst().orElse("PENDING");
        String adminDecision = entries.stream()
                .filter(e -> "ADMIN".equals(e.getVerifierRole()))
                .map(HandoverVideoDtos.VerificationEntryDto::getDecision)
                .findFirst().orElse("PENDING");

        ServiceRequest sr = v.getServiceRequest();
        String carLabel = sr.getCar() != null ? (sr.getCar().getBrand() + " " + sr.getCar().getModel()) : "Vehicle";

        return HandoverVideoDtos.HandoverVideoDto.builder()
                .id(v.getId())
                .requestId(sr.getId())
                .leg(v.getLeg().name())
                .mechanicId(v.getMechanic() != null ? v.getMechanic().getId() : null)
                .mechanicName(v.getMechanic() != null ? v.getMechanic().getName() : null)
                .customerName(sr.getUser() != null ? sr.getUser().getName() : null)
                .carLabel(carLabel)
                .requestStatus(sr.getStatus())
                .durationSeconds(v.getDurationSeconds())
                .fileSize(v.getFileSize())
                .recordedAt(v.getRecordedAt())
                .latitude(v.getLatitude())
                .longitude(v.getLongitude())
                .distanceWarning(v.getDistanceWarning())
                .distanceMeters(v.getDistanceMeters())
                .attemptNo(v.getAttemptNo())
                .status(v.getStatus().name())
                .createdAt(v.getCreatedAt())
                .waitingMinutes(Math.max(0, waitMins))
                .waitingAlert(waitingAlert)
                .signedUrl(signedUrl)
                .verifications(entries)
                .customerDecision(custDecision)
                .adminDecision(adminDecision)
                .build();
    }

    private ServiceRequest getRequestOrThrow(Long id) {
        return serviceRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Service request not found: " + id));
    }

    private void assertAssignedMechanic(ServiceRequest request, Long mechanicId) {
        if (request.getMechanic() == null || !request.getMechanic().getId().equals(mechanicId)) {
            throw new ForbiddenException("You are not the assigned mechanic for this request.");
        }
    }

    private void assertCanAccessRequest(ServiceRequest request, Long userId, String role) {
        if ("ADMIN".equalsIgnoreCase(role)) return;
        if ("CUSTOMER".equalsIgnoreCase(role) && request.getUser() != null && request.getUser().getId().equals(userId)) return;
        if ("MECHANIC".equalsIgnoreCase(role) && request.getMechanic() != null && request.getMechanic().getId().equals(userId)) return;
        throw new ForbiddenException("Access denied to handover video for SR-" + request.getId());
    }

    private LocalDateTime parseRecordedAt(String iso) {
        if (!StringUtils.hasText(iso)) return LocalDateTime.now();
        try {
            return OffsetDateTime.parse(iso).toLocalDateTime();
        } catch (Exception e) {
            try {
                return LocalDateTime.parse(iso);
            } catch (Exception ignored) {
                return LocalDateTime.now();
            }
        }
    }

    private void notifyUser(User user, String message) {
        if (user == null) return;
        notificationRepository.save(Notification.builder()
                .user(user)
                .message(message)
                .isRead(false)
                .createdAt(LocalDateTime.now())
                .build());
    }

    private static double haversineMeters(double lat1, double lon1, double lat2, double lon2) {
        double r = 6371000.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
}
