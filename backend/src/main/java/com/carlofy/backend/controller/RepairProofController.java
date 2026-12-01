package com.carlofy.backend.controller;

import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.model.RepairProof;
import com.carlofy.backend.security.CustomUserDetails;
import com.carlofy.backend.service.RepairProofService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/repair-proofs")
@RequiredArgsConstructor
public class RepairProofController {
    private final RepairProofService repairProofService;

    @GetMapping("/service/{serviceId}")
    @PreAuthorize("hasAnyRole('CUSTOMER', 'MECHANIC', 'ADMIN')")
    public List<RepairProof> getProofs(
            @PathVariable Long serviceId,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return repairProofService.getProofs(serviceId, currentUser);
    }

    @PostMapping("/add")
    @PreAuthorize("hasRole('MECHANIC')")
    public RepairProof addProof(
            @RequestBody Map<String, Object> payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        if (payload.get("serviceId") == null || payload.get("type") == null
                || payload.get("videoUrl") == null || payload.get("description") == null) {
            throw new BadRequestException("serviceId, type, videoUrl, and description are required.");
        }
        Long serviceId = Long.parseLong(payload.get("serviceId").toString());
        String type = payload.get("type").toString();
        String videoUrl = payload.get("videoUrl").toString();
        String description = payload.get("description").toString();

        return repairProofService.addProof(serviceId, type, videoUrl, description, currentUser);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('MECHANIC')")
    public void deleteProof(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        repairProofService.deleteProof(id, currentUser);
    }
}
