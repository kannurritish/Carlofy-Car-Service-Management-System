package com.carlofy.backend.service;

import com.carlofy.backend.exception.ForbiddenException;
import com.carlofy.backend.exception.InvalidTransitionException;
import com.carlofy.backend.exception.ResourceNotFoundException;
import com.carlofy.backend.model.RepairProof;
import com.carlofy.backend.model.ServiceRequest;
import com.carlofy.backend.model.ServiceStatus;
import com.carlofy.backend.repository.RepairProofRepository;
import com.carlofy.backend.repository.ServiceRepository;
import com.carlofy.backend.security.CustomUserDetails;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class RepairProofService {
    private final RepairProofRepository repairProofRepository;
    private final ServiceRepository serviceRepository;
    private final ServiceWorkflowService workflowService;

    public RepairProof addProof(Long serviceId, String type, String videoUrl, String description, CustomUserDetails mechanicUser) {
        ServiceRequest serviceRequest = serviceRepository.findById(serviceId)
                .orElseThrow(() -> new ResourceNotFoundException("Service request not found: " + serviceId));

        if (serviceRequest.getMechanic() == null || !serviceRequest.getMechanic().getId().equals(mechanicUser.getId())) {
            throw new ForbiddenException("Only the assigned mechanic can upload repair evidence for this job.");
        }

        if (ServiceStatus.REQUESTED.name().equals(serviceRequest.getStatus())
                || ServiceStatus.CLOSED.name().equals(serviceRequest.getStatus())) {
            throw new InvalidTransitionException("Cannot upload repair proof when job status is " + serviceRequest.getStatus());
        }

        RepairProof proof = RepairProof.builder()
                .serviceRequest(serviceRequest)
                .type(type)
                .videoUrl(videoUrl)
                .thumbnailUrl("https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?auto=format&fit=crop&q=80&w=400")
                .description(description)
                .uploadedAt(LocalDateTime.now())
                .build();

        return repairProofRepository.save(proof);
    }

    public List<RepairProof> getProofs(Long serviceId, CustomUserDetails actor) {
        ServiceRequest serviceRequest = workflowService.getRequestOrThrow(serviceId);
        workflowService.assertCanViewRequest(serviceRequest, actor);
        return repairProofRepository.findByServiceRequestId(serviceId);
    }

    public void deleteProof(Long id, CustomUserDetails mechanicUser) {
        RepairProof proof = repairProofRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Repair proof not found: " + id));
        ServiceRequest serviceRequest = proof.getServiceRequest();
        if (serviceRequest == null || serviceRequest.getMechanic() == null
                || !serviceRequest.getMechanic().getId().equals(mechanicUser.getId())) {
            throw new ForbiddenException("Only the assigned mechanic can remove this repair proof.");
        }
        repairProofRepository.delete(proof);
    }
}
