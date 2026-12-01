package com.carlofy.backend.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

public class SupportDtos {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CategoryDto {
        private Long id;
        private String name;
        private Integer displayOrder;
        private Boolean active;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CategorySaveRequest {
        private String name;
        private Integer displayOrder;
        private Boolean active;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class FaqDto {
        private Long id;
        private Long categoryId;
        private String categoryName;
        private String question;
        private String answer;
        private Integer displayOrder;
        private Boolean active;
        private Integer helpfulYes;
        private Integer helpfulNo;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class FaqSaveRequest {
        private Long categoryId;
        private String question;
        private String answer;
        private Integer displayOrder;
        private Boolean active;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class FaqFeedbackRequest {
        private Boolean helpful;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SupportSettingsDto {
        private String phone;
        private String email;
        private String address;
        private String workingHours;
        private Boolean callbacksEnabled;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AttachmentDto {
        private Long id;
        private Long messageId;
        private String fileUrl;
        private String fileName;
        private String contentType;
        private Long fileSize;
        private LocalDateTime createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class MessageDto {
        private Long id;
        private Long senderId;
        private String senderName;
        private String senderRole;
        private String message;
        private Boolean isInternal;
        private LocalDateTime createdAt;
        private List<AttachmentDto> attachments;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class TicketSummaryDto {
        private Long id;
        private String ticketNo;
        private Long customerId;
        private String customerName;
        private String customerEmail;
        private String customerPhone;
        private Long categoryId;
        private String categoryName;
        private Long serviceRequestId;
        private String serviceRequestLabel;
        private String subject;
        private String description;
        private String contactPhone;
        private String priority;
        private String status;
        private Long assignedAdminId;
        private String assignedAdminName;
        private Integer rating;
        private String ratingComment;
        private Boolean unreadForCustomer;
        private Boolean unreadForAdmin;
        private Boolean canReopen;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;
        private LocalDateTime resolvedAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class TicketDetailDto {
        private TicketSummaryDto ticket;
        private List<MessageDto> messages;
        private List<AttachmentDto> attachments;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AdminTicketPageResponse {
        private List<TicketSummaryDto> tickets;
        private long openCount;
        private int page;
        private int size;
        private long totalElements;
        private int totalPages;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class StatusUpdateRequest {
        private String status;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PriorityUpdateRequest {
        private String priority;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AssignAdminRequest {
        private Long adminId;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ReopenRequest {
        private String reason;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RateRequest {
        private Integer rating;
        private String comment;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CallbackCreateRequest {
        private String phone;
        private String preferredTime;
        private String notes;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class CallbackDto {
        private Long id;
        private Long customerId;
        private String customerName;
        private String customerEmail;
        private String phone;
        private String preferredTime;
        private String notes;
        private String status;
        private LocalDateTime createdAt;
        private LocalDateTime completedAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SupportAnalyticsDto {
        private long totalTickets;
        private long openTickets;
        private Map<String, Long> byCategory;
        private Map<String, Long> byStatus;
        private Double averageResolutionHours;
        private Double averageRating;
        private long ratedCount;
    }
}
