package com.carlofy.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class AddressRequest {
    @NotBlank(message = "Address label is required")
    @Size(max = 60, message = "Label must be 60 characters or fewer")
    private String label;

    @NotBlank(message = "Contact name is required")
    @Size(max = 120, message = "Contact name must be 120 characters or fewer")
    private String contactName;

    @NotBlank(message = "Contact phone is required")
    @Size(max = 30, message = "Contact phone is too long")
    private String contactPhone;

    @NotBlank(message = "House / flat number is required")
    @Size(max = 120)
    private String house;

    @NotBlank(message = "Street is required")
    @Size(max = 200)
    private String street;

    @NotBlank(message = "Area / locality is required")
    @Size(max = 160)
    private String area;

    @Size(max = 200)
    private String landmark;

    @NotBlank(message = "City is required")
    @Size(max = 100)
    private String city;

    @NotBlank(message = "State is required")
    @Size(max = 100)
    private String state;

    @NotBlank(message = "Pincode is required")
    @Pattern(regexp = "^[0-9]{6}$", message = "Pincode must be a valid 6-digit number")
    private String pincode;

    private Double latitude;
    private Double longitude;
    private String instructions;
    private Boolean isDefault;
}
