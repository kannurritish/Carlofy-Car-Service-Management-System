package com.carlofy.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public class AdminUserDtos {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UserSummaryCountsDto {
        private long totalUsers;
        private long customers;
        private long mechanics;
        private long admins;
        private long activeUsers;
        private long blockedUsers;
        private long pendingUsers;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AdminUserRowDto {
        private Long id;
        private String name;
        private String email;
        private String phone;
        private String profileImage;
        private String role;
        private String status;
        private String blockedReason;
        private String approvalStatus;
        private String specialization;
        private Integer experienceYears;
        private Boolean availability;
        private Boolean mustChangePassword;
        private LocalDateTime lastLoginAt;
        private LocalDateTime deletedAt;
        private LocalDateTime createdAt;
        private Long createdBy;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AdminUserListResponse {
        private UserSummaryCountsDto summary;
        private List<AdminUserRowDto> users;
        private int page;
        private int size;
        private long totalElements;
        private int totalPages;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VehicleSummaryDto {
        private Long id;
        private String brand;
        private String model;
        private String number;
        private String fuelType;
        private String transmission;
        private Integer mileage;
        private String purchaseDate;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AddressSummaryDto {
        private Long id;
        private String label;
        private String fullAddress;
        private String city;
        private String state;
        private String pincode;
        private String contactPhone;
        private Boolean isDefault;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ServiceRequestSummaryDto {
        private Long id;
        private String serviceType;
        private String status;
        private String paymentStatus;
        private LocalDate bookingDate;
        private String bookingTime;
        private String vehicleLabel;
        private String customerName;
        private String mechanicName;
        private Double amount;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AuditLogDto {
        private Long id;
        private String adminName;
        private String adminEmail;
        private String action;
        private String details;
        private LocalDateTime createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AdminUserDetailDto {
        private AdminUserRowDto user;
        // Customer fields
        private List<VehicleSummaryDto> vehicles;
        private List<AddressSummaryDto> addresses;
        private List<ServiceRequestSummaryDto> serviceRequests;
        private long totalRequests;
        private long completedRequests;
        private double totalSpent;
        // Mechanic fields
        private long assignedJobsCount;
        private long completedJobsCount;
        private List<ServiceRequestSummaryDto> mechanicJobs;
        // Audit history
        private List<AuditLogDto> auditLogs;
    }

    @Data
    public static class CreateAdminUserRequest {
        @NotBlank(message = "Name is required")
        @Size(max = 120)
        private String name;

        @NotBlank(message = "Email is required")
        @Size(max = 160)
        private String email;

        @Size(max = 30)
        private String phone;

        @NotBlank(message = "Role is required")
        private String role; // CUSTOMER, MECHANIC, ADMIN

        private String passwordMode; // TEMP_PASSWORD or SET_LINK
        private String temporaryPassword;

        // Optional mechanic fields
        private String specialization;
        private Integer experienceYears;
        private Boolean availability;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CreateAdminUserResponse {
        private AdminUserRowDto user;
        private String temporaryPassword;
        private boolean setPasswordLinkSent;
        private String message;
    }

    @Data
    public static class UpdateAdminUserRequest {
        @NotBlank(message = "Name is required")
        @Size(max = 120)
        private String name;

        @Size(max = 30)
        private String phone;

        private String role;
        private String specialization;
        private Integer experienceYears;
        private Boolean availability;
        private String approvalStatus;
    }

    @Data
    public static class BlockUserRequest {
        @NotBlank(message = "A reason is required to block a user")
        @Size(max = 500)
        private String reason;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class BlockUserResponse {
        private AdminUserRowDto user;
        private String warning;
        private List<ServiceRequestSummaryDto> openAssignedJobs;
    }

    @Data
    public static class ResetPasswordAdminRequest {
        private String mode; // TEMP_PASSWORD or RESET_LINK
        private String temporaryPassword;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ResetPasswordAdminResponse {
        private String temporaryPassword;
        private boolean resetLinkSent;
        private String message;
    }
}
