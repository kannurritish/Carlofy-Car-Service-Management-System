package com.carlofy.backend.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class JobUpdateRequest {
    @NotBlank(message = "Progress note is required")
    private String note;

    private String mediaUrl;
    private Boolean moveToInProgress;
}
