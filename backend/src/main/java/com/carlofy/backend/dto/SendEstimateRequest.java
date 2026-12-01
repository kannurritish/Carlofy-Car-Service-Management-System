package com.carlofy.backend.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import lombok.Data;

@Data
public class SendEstimateRequest {
    @NotNull(message = "Estimate amount is required")
    @Positive(message = "Estimate amount must be greater than zero")
    private Double estimateAmount;

    private Double laborCost;
    private Double partsCost;
    private String note;
}
