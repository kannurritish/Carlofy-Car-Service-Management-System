package com.carlofy.backend.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class VehicleRequest {
    private Long brandId;
    private Long modelId;
    private String customModelName;

    // Optional fallback labels for legacy compatibility
    private String brand;
    private String model;
    private String number;

    @NotBlank(message = "Purchase date is required")
    private String purchaseDate;

    @NotBlank(message = "Number plate is required")
    private String numberPlate;

    @NotBlank(message = "Car colour is required")
    private String colour;

    @NotBlank(message = "Fuel type is required")
    private String fuelType;

    @NotBlank(message = "Transmission is required")
    private String transmission;

    @NotBlank(message = "Insurance expiry date is required")
    private String insuranceExpiry;

    private String warrantyExpiry;

    @NotBlank(message = "PUC expiry date is required")
    private String pucExpiry;

    private String vin;
    private Integer mileage;
}
