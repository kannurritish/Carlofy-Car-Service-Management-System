package com.carlofy.backend.dto;

import com.carlofy.backend.model.JobUpdate;
import com.carlofy.backend.model.RepairProof;
import com.carlofy.backend.model.Review;
import com.carlofy.backend.model.ServiceRequest;
import com.carlofy.backend.model.VisualFault;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ServiceJobDetailResponse {
    private ServiceRequest serviceRequest;
    private List<JobUpdate> jobUpdates;
    private List<RepairProof> repairProofs;
    private List<VisualFault> visualFaults;
    private Review review;
    private List<RescheduleDtos.RescheduleHistoryDto> rescheduleHistory;
}
