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

public class PaymentDtos {

    @Data
    public static class ConfirmPaymentRequest {
        private String method; // PHONEPE, PAYTM, GPAY, BHIM, OTHER_UPI, CASH
        @Size(max = 120, message = "Reference must be 120 characters or fewer")
        private String upiReference;
    }

    @Data
    public static class PaymentClaimRequest {
        @NotBlank(message = "Payment method is required")
        private String method; // PHONEPE, PAYTM, GPAY, BHIM, OTHER_UPI, CASH

        @Size(max = 120, message = "Reference must be 120 characters or fewer")
        private String upiReference;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SendPaymentLinkResponse {
        private Long requestId;
        private Double amount;
        private String garageUpiId;
        private String garageName;
        private List<String> channelsNotified;
        private String whatsappLink;
        private LocalDateTime sentAt;
        private String message;
    }

    @Data
    public static class PaymentSettingsRequest {
        @NotBlank(message = "Garage UPI ID is required")
        @Size(max = 120)
        private String garageUpiId;

        @NotBlank(message = "Garage display name is required")
        @Size(max = 120)
        private String garageName;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class BillLineItem {
        private String name;
        private Integer quantity;
        private Double unitPrice;
        private Double lineTotal;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PaymentSummaryDto {
        private Long paymentId;
        private Double amount;
        private String method; // PHONEPE, PAYTM, GPAY, BHIM, OTHER_UPI, CASH
        private String status; // PENDING, REQUESTED, AWAITING_CONFIRMATION, PAID
        private String upiReference;
        private Boolean customerMarkedPaid;
        private LocalDateTime customerMarkedPaidAt;
        private LocalDateTime requestedAt;
        private LocalDateTime paidClaimedAt;
        private Boolean awaitingConfirmationOverdue;
        private String confirmedByName;
        private String confirmedByRole;
        private LocalDateTime confirmedAt;
        private LocalDateTime createdAt;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class BillResponseDto {
        private Long requestId;
        private String serviceType;
        private String status;
        private LocalDate bookingDate;
        private String bookingTime;
        private String vehicleLabel;
        private String vehiclePlate;
        private String customerName;
        private String customerPhone;
        private String mechanicName;
        private String mechanicPhone;
        private Boolean pickupRequired;
        private List<BillLineItem> packages;
        private Double packagesSubtotal;
        private Double approvedExtraWork;
        private String extraWorkNote;
        private Double finalAmount;
        private Boolean amountLocked;
        private String garageUpiId;
        private String garageName;
        private PaymentSummaryDto payment;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AdminPaymentRowDto {
        private Long id;
        private Long requestId;
        private String customerName;
        private String customerPhone;
        private String vehicleLabel;
        private String serviceType;
        private String mechanicName;
        private Double amount;
        private String method;
        private String status;
        private String upiReference;
        private Boolean customerMarkedPaid;
        private String confirmedByName;
        private String confirmedByRole;
        private LocalDateTime requestedAt;
        private LocalDateTime paidClaimedAt;
        private Boolean awaitingConfirmationOverdue;
        private LocalDateTime confirmedAt;
        private LocalDateTime createdAt;
    }
}
