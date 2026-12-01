package com.carlofy.backend.service;

import com.carlofy.backend.dto.TrackingDtos;
import org.springframework.stereotype.Component;

@Component
public class PollingTrackingTransport implements TrackingTransport {
    @Override
    public void publishLocation(TrackingDtos.TrackingSnapshotDto snapshot) {
        // Polling clients fetch latest snapshot via REST endpoints every 5-10 seconds.
    }
}
