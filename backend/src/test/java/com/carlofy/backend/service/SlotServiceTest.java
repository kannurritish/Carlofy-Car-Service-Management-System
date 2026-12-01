package com.carlofy.backend.service;

import com.carlofy.backend.dto.SlotDtos;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.model.ServiceSlot;
import com.carlofy.backend.repository.ServiceRepository;
import com.carlofy.backend.repository.ServiceSlotRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SlotServiceTest {

    @Mock private ServiceSlotRepository slotRepository;
    @Mock private ServiceRepository serviceRepository;

    @InjectMocks
    private SlotService slotService;

    private ServiceSlot morningSlot;
    private ServiceSlot lateEveningSlot;

    @BeforeEach
    void setUp() {
        morningSlot = ServiceSlot.builder()
                .id(1L).label("09:00 AM - 11:00 AM")
                .startTime(LocalTime.of(9, 0)).endTime(LocalTime.of(11, 0)).capacity(30).build();
        lateEveningSlot = ServiceSlot.builder()
                .id(5L).label("06:00 PM - 08:00 PM")
                .startTime(LocalTime.of(18, 0)).endTime(LocalTime.of(20, 0)).capacity(30).build();
    }

    @Test
    void returnsAvailabilityWithRemainingAndDisablesFullSlots() {
        LocalDate tomorrow = LocalDate.now().plusDays(1);
        when(slotRepository.findAllByOrderByStartTimeAsc()).thenReturn(List.of(morningSlot, lateEveningSlot));
        when(serviceRepository.countActiveBySlotIdAndSlotDate(1L, tomorrow)).thenReturn(18L);
        when(serviceRepository.countActiveBySlotIdAndSlotDate(5L, tomorrow)).thenReturn(30L);

        List<SlotDtos.SlotAvailabilityDto> slots = slotService.getSlotsForDate(tomorrow);
        assertEquals(2, slots.size());

        assertEquals(12, slots.get(0).getRemaining());
        assertTrue(slots.get(0).isAvailable());

        assertEquals(0, slots.get(1).getRemaining());
        assertFalse(slots.get(1).isAvailable());
        assertEquals("Full", slots.get(1).getBlockedReason());
    }

    @Test
    void locksSlotAndRejectsFullOrOutOfWindowDates() {
        LocalDate tomorrow = LocalDate.now().plusDays(1);
        when(slotRepository.findById(1L)).thenReturn(Optional.of(morningSlot));
        when(slotRepository.findByIdForUpdate(1L)).thenReturn(Optional.of(morningSlot));
        when(serviceRepository.countActiveBySlotIdAndSlotDate(1L, tomorrow)).thenReturn(30L);

        // Rejects when capacity already reached under lock
        assertThrows(BadRequestException.class,
                () -> slotService.reserveAndValidateSlot(1L, null, tomorrow, null));

        // Succeeds when spot is free
        when(serviceRepository.countActiveBySlotIdAndSlotDate(1L, tomorrow)).thenReturn(29L);
        ServiceSlot reserved = slotService.reserveAndValidateSlot(1L, null, tomorrow, null);
        assertEquals(1L, reserved.getId());
        verify(slotRepository, times(2)).findByIdForUpdate(1L);

        // Rejects date past 30-day booking window
        LocalDate tooFar = LocalDate.now().plusDays(35);
        assertThrows(BadRequestException.class,
                () -> slotService.reserveAndValidateSlot(1L, null, tooFar, null));
    }
}
