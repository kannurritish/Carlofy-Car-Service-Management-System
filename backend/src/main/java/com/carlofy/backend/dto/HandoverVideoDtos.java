package com.carlofy.backend.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.*;

import java.time.LocalDateTime;
import java.util.List;

public class HandoverVideoDtos {

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VerifyVideoRequest {
        @NotBlank(message = "Decision is required (APPROVED or REJECTED)")
        private String decision;
        private String reason;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ResolveDisputeRequest {
        @NotBlank(message = "Action is required (APPROVE_AND_GENERATE_OTP or REQUIRE_RE_RECORD)")
        private String action;
        private String reason;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class VerificationEntryDto {
        private String verifierRole;
        private String decision;
        private String reason;
        private String verifierName;
        private LocalDateTime decidedAt;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class HandoverVideoDto {
        private Long id;
        private Long requestId;
        private String leg;
        private Long mechanicId;
        private String mechanicName;
        private String customerName;
        private String carLabel;
        private String requestStatus;
        private Integer durationSeconds;
        private Long fileSize;
        private LocalDateTime recordedAt;
        private Double latitude;
        private Double longitude;
        private Boolean distanceWarning;
        private Double distanceMeters;
        private Integer attemptNo;
        private String status;
        private LocalDateTime createdAt;
        private Long waitingMinutes;
        private Boolean waitingAlert;
        private String signedUrl;
        private List<VerificationEntryDto> verifications;
        private String customerDecision;
        private String adminDecision;
    }
}
