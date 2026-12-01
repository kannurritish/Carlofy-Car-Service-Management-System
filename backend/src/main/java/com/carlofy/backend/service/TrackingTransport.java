package com.carlofy.backend.service;

import com.carlofy.backend.dto.TrackingDtos;

/**
 * Transport abstraction for live mechanic location updates.
 * Currently backed by polling; can be replaced with SSE or WebSocket without changing callers.
 */
public interface TrackingTransport {
    void publishLocation(TrackingDtos.TrackingSnapshotDto snapshot);
}
