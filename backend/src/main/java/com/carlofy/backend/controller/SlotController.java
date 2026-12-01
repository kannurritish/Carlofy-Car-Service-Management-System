package com.carlofy.backend.controller;

import com.carlofy.backend.dto.SlotDtos;
import com.carlofy.backend.service.SlotService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequiredArgsConstructor
public class SlotController {

    private final SlotService slotService;

    @GetMapping("/api/slots")
    @PreAuthorize("isAuthenticated()")
    public List<SlotDtos.SlotAvailabilityDto> getSlotsForDate(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return slotService.getSlotsForDate(date);
    }

    @GetMapping("/api/slots/config")
    @PreAuthorize("isAuthenticated()")
    public SlotDtos.SlotBookingConfigDto getBookingConfig() {
        return slotService.getBookingConfig();
    }

    @GetMapping("/api/admin/slots/summary")
    @PreAuthorize("hasRole('ADMIN')")
    public List<SlotDtos.DailySlotLoadDto> getAdminReadOnlySlotSummary(
            @RequestParam(defaultValue = "7") int days) {
        return slotService.getAdminSlotSummary(days);
    }
}
