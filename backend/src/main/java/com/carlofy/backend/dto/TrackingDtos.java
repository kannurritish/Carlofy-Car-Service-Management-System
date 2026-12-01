package com.carlofy.backend.dto;

import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.time.LocalDateTime;

public class TrackingDtos {

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class LocationUpdateRequest {
        @NotNull(message = "requestId is required")
        private Long requestId;
        private String leg;
        @NotNull(message = "lat is required")
        private Double lat;
        @NotNull(message = "lng is required")
        private Double lng;
        private Double accuracy;
        private Double speed;
        private Double heading;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class TrackingSnapshotDto {
        private Long requestId;
        private String leg;
        private String tripStatus;
        private LocalDateTime startedAt;
        private LocalDateTime arrivedAt;
        private Long mechanicId;
        private String mechanicName;
        private String mechanicPhone;
        private Double mechanicLat;
        private Double mechanicLng;
        private Double accuracy;
        private Double speed;
        private Double heading;
        private LocalDateTime lastUpdatedAt;
        private Long secondsSinceUpdate;
        private Boolean stale;
        private Double destLat;
        private Double destLng;
        private String destAddress;
        private Integer etaMinutes;
        private Double distanceMeters;
        private String carLabel;
    }
}
