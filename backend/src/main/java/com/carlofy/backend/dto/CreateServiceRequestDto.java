package com.carlofy.backend.dto;

import lombok.Data;

import java.util.List;

@Data
public class CreateServiceRequestDto {
    private Long vehicleId;
    private CarRef car;
    private UserRef user;

    private String serviceType;
    private Long slotId;
    private String bookingDate;
    private String bookingTime;
    private Double cost;

    private String dropoffType; // PICKUP_DELIVERY or SELF_DROPOFF
    private Boolean pickupRequired;
    private Long pickupAddressId;
    private Long deliveryAddressId;
    private String pickupAddress;
    private String customerNotes;

    private Long rebookedFromRequestId;

    private List<ItemDto> items;

    // Optional fault video attached in Step 3
    private FaultVideoDto faultVideo;

    @Data
    public static class CarRef {
        private Long id;
    }

    @Data
    public static class UserRef {
        private Long id;
    }

    @Data
    public static class ItemDto {
        private Long packageId;
        private Integer quantity = 1;
    }

    @Data
    public static class FaultVideoDto {
        private String symptomType;
        private String fileName;
        private String fileUrl;
    }
}
