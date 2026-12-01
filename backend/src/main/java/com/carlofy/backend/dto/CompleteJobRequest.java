package com.carlofy.backend.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.Data;

@Data
public class CompleteJobRequest {
    private String technicianNotes;

    @Min(value = -20, message = "Health impact must be at least -20")
    @Max(value = 20, message = "Health impact must be at most 20")
    private Integer healthImpact;

    private String note;
    private String mediaUrl;
}
