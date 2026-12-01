package com.carlofy.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

public class PickupOtpDtos {

    @Data
    public static class VerifyOtpRequest {
        @NotBlank(message = "OTP is required")
        @Pattern(regexp = "^[0-9]{6}$", message = "OTP must be 6 digits")
        private String otp;
    }

    @Data
    public static class ReasonRequest {
        @NotBlank(message = "Please provide a reason")
        private String reason;
    }

    @Data
    public static class RescheduleRequest {
        private Long slotId;
        private String bookingDate;
        private String bookingTime;
        private String note;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CustomerOtpResponse {
        private Long requestId;
        private String type; // PICKUP or DELIVERY or NONE
        private String status; // PENDING, VERIFIED, LOCKED, EXPIRED, NONE
        private String otp; // Plain OTP only for owning customer when PENDING
        private LocalDateTime expiresAt;
        private Integer attempts;
        private Integer maxAttempts;
        private Integer attemptsRemaining;
        private Long resendCooldownSeconds;
        private String mechanicName;
        private String mechanicPhone;
        private String pickupWindow;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OtpStatusSummaryDto {
        private String type; // PICKUP or DELIVERY or NONE
        private String status; // NONE, PENDING, VERIFIED, LOCKED, EXPIRED
        private Integer attempts;
        private Integer maxAttempts;
        private Integer attemptsRemaining;
        private LocalDateTime expiresAt;
        private LocalDateTime verifiedAt;
    }
}
