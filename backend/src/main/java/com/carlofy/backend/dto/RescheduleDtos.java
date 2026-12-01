package com.carlofy.backend.dto;

import com.carlofy.backend.model.ServiceRequest;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public class RescheduleDtos {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RescheduleOptionsDto {
        private Long requestId;
        private String currentStatus;
        private LocalDate currentSlotDate;
        private Long currentSlotId;
        private String currentSlotLabel;
        private boolean pickupRequired;
        private Long currentPickupAddressId;
        private String currentPickupAddressSnapshot;
        private Long currentDeliveryAddressId;
        private String currentDeliveryAddressSnapshot;
        private boolean allowed;
        private String blockedReason;
        private int rescheduleCount;
        private int maxReschedules;
        private int minHoursBeforeSlot;
        private boolean mechanicAssigned;
        private String assignedMechanicName;
        private SlotDtos.SlotBookingConfigDto bookingConfig;
        private LocalDate selectedDate;
        private List<SlotDtos.SlotAvailabilityDto> slots;
        private List<RescheduleHistoryDto> history;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RescheduleRequestDto {
        private String slotDate;
        private Long slotId;
        private Long pickupAddressId;
        private Long deliveryAddressId;
        private String reason;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RescheduleResponseDto {
        private ServiceRequest serviceRequest;
        private boolean mechanicReacceptanceRequired;
        private String message;
        private List<RescheduleHistoryDto> history;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RescheduleHistoryDto {
        private Long id;
        private LocalDate oldDate;
        private Long oldSlotId;
        private String oldSlotLabel;
        private LocalDate newDate;
        private Long newSlotId;
        private String newSlotLabel;
        private Long oldPickupAddressId;
        private Long newPickupAddressId;
        private Long oldDeliveryAddressId;
        private Long newDeliveryAddressId;
        private String reason;
        private Long rescheduledBy;
        private String rescheduledByName;
        private LocalDateTime rescheduledAt;

        public static RescheduleHistoryDto fromEntity(com.carlofy.backend.model.RescheduleHistory h) {
            return RescheduleHistoryDto.builder()
                    .id(h.getId())
                    .oldDate(h.getOldDate())
                    .oldSlotId(h.getOldSlot() != null ? h.getOldSlot().getId() : null)
                    .oldSlotLabel(h.getOldSlot() != null ? h.getOldSlot().getLabel() : null)
                    .newDate(h.getNewDate())
                    .newSlotId(h.getNewSlot() != null ? h.getNewSlot().getId() : null)
                    .newSlotLabel(h.getNewSlot() != null ? h.getNewSlot().getLabel() : null)
                    .oldPickupAddressId(h.getOldPickupAddressId())
                    .newPickupAddressId(h.getNewPickupAddressId())
                    .oldDeliveryAddressId(h.getOldDeliveryAddressId())
                    .newDeliveryAddressId(h.getNewDeliveryAddressId())
                    .reason(h.getReason())
                    .rescheduledBy(h.getRescheduledBy() != null ? h.getRescheduledBy().getId() : null)
                    .rescheduledByName(h.getRescheduledBy() != null ? h.getRescheduledBy().getName() : null)
                    .rescheduledAt(h.getRescheduledAt())
                    .build();
        }
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RebookDraftDto {
        private Long sourceRequestId;
        private String sourceStatus;
        private Long vehicleId;
        private String vehicleLabel;
        private boolean pickupRequired;
        private String dropoffType;
        private Long pickupAddressId;
        private boolean pickupAddressMissing;
        private Long deliveryAddressId;
        private boolean deliveryAddressMissing;
        private String customerNotes;
        private List<RebookPackageItemDto> items;
        private List<String> warnings;
        private double estimatedTotal;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RebookPackageItemDto {
        private Long packageId;
        private String packageName;
        private String categoryName;
        private int quantity;
        private double oldPriceAtBooking;
        private double currentPrice;
        private double priceDifference;
        private boolean available;
        private boolean priceChanged;
        private String unavailableReason;
        private ServicePackageViewDto currentPackage;
    }
}
