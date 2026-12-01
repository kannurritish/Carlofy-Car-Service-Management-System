package com.carlofy.backend.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

public class SlotDtos {

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SlotAvailabilityDto {
        private Long id;
        private String label;
        private LocalTime startTime;
        private LocalTime endTime;
        private int capacity;
        private long booked;
        private long remaining;
        private boolean available;
        private boolean past;
        private String blockedReason;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SlotBookingConfigDto {
        private LocalDate minDate;
        private LocalDate maxDate;
        private int maxAdvanceDays;
        private boolean blockSundays;
        private List<String> blockedDates;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class DailySlotLoadDto {
        private LocalDate date;
        private List<SlotAvailabilityDto> slots;
    }
}
