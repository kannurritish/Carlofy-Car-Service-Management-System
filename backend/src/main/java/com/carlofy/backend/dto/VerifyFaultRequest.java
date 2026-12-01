package com.carlofy.backend.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class VerifyFaultRequest {
    @NotBlank(message = "Fault verification notes are required")
    private String faultVerificationNotes;

    private Long visualFaultId;
    private String detectedFault;
    private String technicianRecommendations;
}
