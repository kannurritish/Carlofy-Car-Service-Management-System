package com.carlofy.backend.service;

import com.carlofy.backend.exception.ForbiddenException;
import com.carlofy.backend.exception.ResourceNotFoundException;
import com.carlofy.backend.model.Car;
import com.carlofy.backend.model.User;
import com.carlofy.backend.model.VisualFault;
import com.carlofy.backend.repository.CarRepository;
import com.carlofy.backend.repository.VisualFaultRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class VisualAnalysisService {
    private final VisualFaultRepository visualFaultRepository;
    private final CarRepository carRepository;

    public VisualFault analyzeVideo(Long carId, User user, String symptomType, String fileName, String fileUrl) {
        Car car = carRepository.findById(carId)
                .orElseThrow(() -> new ResourceNotFoundException("Car not found: " + carId));

        if (!car.getUser().getId().equals(user.getId())) {
            throw new ForbiddenException("You can only upload diagnostics for your own vehicles.");
        }

        VisualFault record = VisualFault.builder()
                .car(car)
                .user(user)
                .fileName(fileName)
                .fileUrl(fileUrl)
                .symptomType(symptomType)
                .detectedFault("Pending Mechanic Inspection")
                .confidenceScore(0.0)
                .technicianRecommendations("A mechanic is reviewing the diagnostic footage...")
                .status("PENDING")
                .createdAt(LocalDateTime.now())
                .build();

        return visualFaultRepository.save(record);
    }

    public VisualFault reviewDiagnostic(Long id, String detectedFault, String recommendations) {
        VisualFault record = visualFaultRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Diagnostic record not found: " + id));
        record.setDetectedFault(detectedFault);
        record.setTechnicianRecommendations(recommendations);
        record.setStatus("REVIEWED");
        record.setConfidenceScore(1.0);
        return visualFaultRepository.save(record);
    }

    public List<VisualFault> getMyLogs(User user) {
        return visualFaultRepository.findByUserOrderByCreatedAtDesc(user);
    }

    public List<VisualFault> getAllLogs() {
        return visualFaultRepository.findAllByOrderByCreatedAtDesc();
    }

    public VisualFault getLogById(Long id) {
        return visualFaultRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Diagnostic record not found: " + id));
    }

    public void deleteLog(Long id, User user) {
        VisualFault log = visualFaultRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Diagnostic record not found: " + id));
        boolean isMechanic = user.getRole() == User.Role.MECHANIC;
        if (!log.getUser().getId().equals(user.getId()) && !isMechanic) {
            throw new ForbiddenException("Unauthorized to delete this diagnostic record");
        }
        visualFaultRepository.delete(log);
    }
}
