package com.carlofy.backend.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class AssignMechanicRequest {
    @NotNull(message = "mechanicId is required")
    private Long mechanicId;
}
