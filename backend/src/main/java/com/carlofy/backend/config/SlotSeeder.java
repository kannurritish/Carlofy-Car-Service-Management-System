package com.carlofy.backend.config;

import com.carlofy.backend.model.ServiceSlot;
import com.carlofy.backend.repository.ServiceSlotRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

import java.time.LocalTime;
import java.util.List;

@Component
@RequiredArgsConstructor
public class SlotSeeder implements CommandLineRunner {

    private final ServiceSlotRepository slotRepository;

    @Override
    public void run(String... args) {
        if (slotRepository.count() == 0) {
            List<ServiceSlot> defaults = List.of(
                    ServiceSlot.builder().label("09:00 AM - 11:00 AM").startTime(LocalTime.of(9, 0)).endTime(LocalTime.of(11, 0)).capacity(30).build(),
                    ServiceSlot.builder().label("11:00 AM - 01:00 PM").startTime(LocalTime.of(11, 0)).endTime(LocalTime.of(13, 0)).capacity(30).build(),
                    ServiceSlot.builder().label("02:00 PM - 04:00 PM").startTime(LocalTime.of(14, 0)).endTime(LocalTime.of(16, 0)).capacity(30).build(),
                    ServiceSlot.builder().label("04:00 PM - 06:00 PM").startTime(LocalTime.of(16, 0)).endTime(LocalTime.of(18, 0)).capacity(30).build(),
                    ServiceSlot.builder().label("06:00 PM - 08:00 PM").startTime(LocalTime.of(18, 0)).endTime(LocalTime.of(20, 0)).capacity(30).build()
            );
            slotRepository.saveAll(defaults);
        }
    }
}
