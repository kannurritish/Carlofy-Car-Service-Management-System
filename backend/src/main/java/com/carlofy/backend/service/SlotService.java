package com.carlofy.backend.service;

import com.carlofy.backend.dto.SlotDtos;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ResourceNotFoundException;
import com.carlofy.backend.model.ServiceSlot;
import com.carlofy.backend.repository.ServiceRepository;
import com.carlofy.backend.repository.ServiceSlotRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class SlotService {

    private final ServiceSlotRepository slotRepository;
    private final ServiceRepository serviceRepository;

    @Value("${app.slots.max-advance-days:30}")
    private int maxAdvanceDays = 30;

    @Value("${app.slots.block-sundays:false}")
    private boolean blockSundays = false;

    @Value("${app.slots.blocked-dates:}")
    private String blockedDatesCsv = "";

    public SlotDtos.SlotBookingConfigDto getBookingConfig() {
        LocalDate today = LocalDate.now();
        int days = maxAdvanceDays > 0 ? maxAdvanceDays : 30;
        List<String> blockedList = parseBlockedDates().stream()
                .map(LocalDate::toString)
                .sorted()
                .toList();
        return SlotDtos.SlotBookingConfigDto.builder()
                .minDate(today)
                .maxDate(today.plusDays(days))
                .maxAdvanceDays(days)
                .blockSundays(blockSundays)
                .blockedDates(blockedList)
                .build();
    }

    @Transactional(readOnly = true)
    public List<SlotDtos.SlotAvailabilityDto> getSlotsForDate(LocalDate date) {
        String dateBlockedReason = validateBookableDateReason(date);
        LocalDate today = LocalDate.now();
        LocalTime now = LocalTime.now();

        List<ServiceSlot> fixedSlots = slotRepository.findAllByOrderByStartTimeAsc();
        List<SlotDtos.SlotAvailabilityDto> out = new ArrayList<>();

        for (ServiceSlot slot : fixedSlots) {
            if (slot.getStartTime() == null || slot.getLabel() == null) continue;

            long booked = serviceRepository.countActiveBySlotIdAndSlotDate(slot.getId(), date);
            int capacity = slot.getCapacity() != null ? slot.getCapacity() : 30;
            long remaining = Math.max(0L, capacity - booked);
            boolean past = date.isBefore(today) || (date.equals(today) && !now.isBefore(slot.getStartTime()));

            String blockedReason = dateBlockedReason;
            if (blockedReason == null && past) {
                blockedReason = "Start time has passed";
            } else if (blockedReason == null && remaining == 0) {
                blockedReason = "Full";
            }

            boolean available = dateBlockedReason == null && !past && remaining > 0;
            out.add(SlotDtos.SlotAvailabilityDto.builder()
                    .id(slot.getId())
                    .label(slot.getLabel())
                    .startTime(slot.getStartTime())
                    .endTime(slot.getEndTime())
                    .capacity(capacity)
                    .booked(booked)
                    .remaining(remaining)
                    .available(available)
                    .past(past)
                    .blockedReason(blockedReason)
                    .build());
        }
        return out;
    }

    /**
     * Validates date/time window and acquires a PESSIMISTIC_WRITE row lock on the chosen slot
     * inside the caller's transaction so concurrent bookings/reschedules cannot oversell the last spot.
     */
    @Transactional
    public ServiceSlot reserveAndValidateSlot(Long requestedSlotId, String requestedLabel, LocalDate date, Long currentSlotIdIfSameDate) {
        if (date == null) {
            throw new BadRequestException("Booking date is required.");
        }
        String dateBlocked = validateBookableDateReason(date);
        if (dateBlocked != null) {
            throw new BadRequestException(dateBlocked);
        }

        ServiceSlot resolved;
        if (requestedSlotId != null) {
            resolved = slotRepository.findById(requestedSlotId)
                    .orElseThrow(() -> new ResourceNotFoundException("Selected service slot not found."));
        } else if (StringUtils.hasText(requestedLabel)) {
            resolved = slotRepository.findByLabelIgnoreCase(requestedLabel.trim())
                    .orElseGet(() -> matchClosestSlot(requestedLabel.trim()));
        } else {
            throw new BadRequestException("Please select a service slot.");
        }

        // Row-level DB lock to serialize concurrent last-spot reservations
        ServiceSlot lockedSlot = slotRepository.findByIdForUpdate(resolved.getId())
                .orElse(resolved);

        LocalDate today = LocalDate.now();
        if (date.equals(today) && lockedSlot.getStartTime() != null && !LocalTime.now().isBefore(lockedSlot.getStartTime())) {
            throw new BadRequestException("Selected slot (" + lockedSlot.getLabel() + ") has already started for today. Please choose a later slot or future date.");
        }

        // Only check remaining capacity if this request isn't already occupying this exact slot on this date
        boolean alreadyHoldingThisSlot = currentSlotIdIfSameDate != null && currentSlotIdIfSameDate.equals(lockedSlot.getId());
        if (!alreadyHoldingThisSlot) {
            int capacity = lockedSlot.getCapacity() != null ? lockedSlot.getCapacity() : 30;
            long booked = serviceRepository.countActiveBySlotIdAndSlotDate(lockedSlot.getId(), date);
            if (booked >= capacity) {
                throw new BadRequestException("Selected slot (" + lockedSlot.getLabel() + ") just became full for " + date + ". Please pick another slot.");
            }
        }

        return lockedSlot;
    }

    @Transactional(readOnly = true)
    public List<SlotDtos.DailySlotLoadDto> getAdminSlotSummary(int days) {
        int span = Math.max(1, Math.min(days, 14));
        LocalDate start = LocalDate.now();
        List<ServiceSlot> fixedSlots = slotRepository.findAllByOrderByStartTimeAsc();
        List<SlotDtos.DailySlotLoadDto> summary = new ArrayList<>();

        for (int i = 0; i < span; i++) {
            LocalDate d = start.plusDays(i);
            List<SlotDtos.SlotAvailabilityDto> daySlots = new ArrayList<>();
            for (ServiceSlot s : fixedSlots) {
                if (s.getStartTime() == null || s.getLabel() == null) continue;
                long booked = serviceRepository.countActiveBySlotIdAndSlotDate(s.getId(), d);
                int capacity = s.getCapacity() != null ? s.getCapacity() : 30;
                long remaining = Math.max(0L, capacity - booked);
                daySlots.add(SlotDtos.SlotAvailabilityDto.builder()
                        .id(s.getId())
                        .label(s.getLabel())
                        .startTime(s.getStartTime())
                        .endTime(s.getEndTime())
                        .capacity(capacity)
                        .booked(booked)
                        .remaining(remaining)
                        .available(remaining > 0)
                        .past(false)
                        .build());
            }
            summary.add(SlotDtos.DailySlotLoadDto.builder().date(d).slots(daySlots).build());
        }
        return summary;
    }

    private String validateBookableDateReason(LocalDate date) {
        LocalDate today = LocalDate.now();
        int days = maxAdvanceDays > 0 ? maxAdvanceDays : 30;
        if (date.isBefore(today)) {
            return "Cannot book a past date.";
        }
        if (date.isAfter(today.plusDays(days))) {
            return "Bookings are open only for the next " + days + " days.";
        }
        if (blockSundays && date.getDayOfWeek() == DayOfWeek.SUNDAY) {
            return "Workshop is closed on Sundays. Please pick another day.";
        }
        if (parseBlockedDates().contains(date)) {
            return "Selected date is a holiday and unavailable for bookings.";
        }
        return null;
    }

    private Set<LocalDate> parseBlockedDates() {
        if (!StringUtils.hasText(blockedDatesCsv)) return Set.of();
        return Arrays.stream(blockedDatesCsv.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .map(LocalDate::parse)
                .collect(Collectors.toSet());
    }

    private ServiceSlot matchClosestSlot(String label) {
        List<ServiceSlot> all = slotRepository.findAllByOrderByStartTimeAsc();
        if (all.isEmpty()) {
            throw new BadRequestException("No default service slots configured.");
        }
        String lower = label.toLowerCase();
        if (lower.startsWith("09:") || lower.startsWith("10:")) return all.get(0);
        if ((lower.startsWith("11:") || lower.startsWith("12:")) && all.size() > 1) return all.get(1);
        if ((lower.startsWith("01:") || lower.startsWith("02:") || lower.startsWith("03:") || lower.startsWith("13:") || lower.startsWith("14:")) && all.size() > 2) return all.get(2);
        if ((lower.startsWith("04:") || lower.startsWith("05:") || lower.startsWith("16:") || lower.startsWith("17:")) && all.size() > 3) return all.get(3);
        if ((lower.startsWith("06:") || lower.startsWith("07:") || lower.startsWith("08:") || lower.startsWith("18:")) && all.size() > 4) return all.get(4);
        throw new BadRequestException("Invalid slot selected: " + label);
    }
}
