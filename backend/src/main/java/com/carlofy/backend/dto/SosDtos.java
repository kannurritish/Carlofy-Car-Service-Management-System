package com.carlofy.backend.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

public class SosDtos {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SosServiceDto {
        private Long id;
        private String name;
        private String iconUrl;
        private String description;
        private Double basePrice;
        private String durationText;
        private String inclusions;
        private String availableFrom;
        private String availableTo;
        private Boolean active;
        private Boolean currentlyWithinHours;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SosServiceSaveRequest {
        private String name;
        private String iconUrl;
        private String description;
        private Double basePrice;
        private String durationText;
        private String inclusions;
        private String availableFrom;
        private String availableTo;
        private Boolean active;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SosMediaDto {
        private Long id;
        private String fileUrl;
        private String type;
        private String uploadedByName;
        private String uploadedByRole;
        private LocalDateTime createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SosHistoryDto {
        private Long id;
        private String status;
        private String changedByName;
        private String changedByRole;
        private LocalDateTime changedAt;
        private String note;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AssignMechanicOptionDto {
        private Long id;
        private String name;
        private String phone;
        private String specialization;
        private Integer experienceYears;
        private Boolean availability;
        private String approvalStatus;
        private Boolean selectable;
        private String reasonLabel;
        private Integer openJobCount;
        private Double lastLatitude;
        private Double lastLongitude;
        private LocalDateTime lastSeenAt;
        private Double distanceKm;
        private Integer estimatedEtaMinutes;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SosRequestDto {
        private Long id;
        private Long customerId;
        private String customerName;
        private String customerEmail;
        private String customerPhone;

        private Long vehicleId;
        private String vehicleBrand;
        private String vehicleModel;
        private String vehicleNumber;

        private Long sosServiceId;
        private String sosServiceName;
        private String sosServiceIcon;
        private Double basePrice;
        private String durationText;

        private Double latitude;
        private Double longitude;
        private String addressText;
        private String contactPhone;
        private String callbackPreference;
        private String notes;

        private String extraWorkDescription;
        private Double extraWorkCost;
        private Boolean extraWorkApproved;

        private Boolean needsTowing;
        private Boolean needsGarage;
        private String status;
        private String paymentStatus;
        private PaymentDtos.PaymentSummaryDto paymentSummary;

        private Integer etaMinutes;
        private Long assignedMechanicId;
        private String assignedMechanicName;
        private String assignedMechanicPhone;
        private Double mechanicLatitude;
        private Double mechanicLongitude;
        private LocalDateTime mechanicLastSeenAt;

        private LocalDateTime assignedAt;
        private LocalDateTime acceptedAt;
        private LocalDateTime arrivedAt;
        private LocalDateTime completedAt;
        private Double finalAmount;
        private Long convertedRequestId;
        private LocalDateTime createdAt;

        private Boolean canCancel;
        private Boolean unassignedOverdue;
        private Boolean unacceptedOverdue;
        private Long minutesWaiting;

        private List<SosMediaDto> media;
        private List<SosHistoryDto> history;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AdminSosDashboardResponse {
        private int unassignedAlertMinutes;
        private int unacceptedTimeoutMinutes;
        private List<SosRequestDto> requests;
        private List<AssignMechanicOptionDto> availableMechanics;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AssignRequest {
        private Long mechanicId;
        private Integer etaMinutes;
        /** Admin override: allow assigning an approved but unavailable mechanic */
        private Boolean override;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AcceptRequest {
        private Integer etaMinutes;
        private Double latitude;
        private Double longitude;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class DeclineRequest {
        private String reason;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class StatusUpdateRequest {
        private String status;
        private Boolean needsTowing;
        private Boolean needsGarage;
        private String note;
        private Double latitude;
        private Double longitude;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ExtraWorkRequest {
        private String description;
        private Double cost;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CancelRequest {
        private String reason;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class MechanicLocationAvailabilityRequest {
        private Boolean availability;
        private Double latitude;
        private Double longitude;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ConvertToServiceResponse {
        private SosRequestDto sosRequest;
        private Long convertedServiceRequestId;
        private String message;
    }
}
