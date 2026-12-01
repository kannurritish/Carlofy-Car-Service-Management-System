package com.carlofy.backend.service;

import com.carlofy.backend.dto.TrackingDtos;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.InvalidTransitionException;
import com.carlofy.backend.exception.ResourceNotFoundException;
import com.carlofy.backend.exception.ForbiddenException;
import com.carlofy.backend.model.*;
import com.carlofy.backend.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class TripTrackingService {

    private static final long MIN_UPDATE_INTERVAL_SECONDS = 3;

    private final ServiceRepository serviceRepository;
    private final TripLegRepository tripLegRepository;
    private final MechanicLocationRepository locationRepository;
    private final JobUpdateRepository jobUpdateRepository;
    private final NotificationRepository notificationRepository;
    private final TrackingTransport trackingTransport;

    @Value("${app.tracking.retention-days:7}")
    private int retentionDays;

    @Value("${app.tracking.stale-seconds:60}")
    private long staleSeconds;

    @Transactional
    public TrackingDtos.TrackingSnapshotDto startTrip(Long requestId, Long mechanicId) {
        ServiceRequest request = getRequestOrThrow(requestId);
        assertAssignedMechanic(request, mechanicId);
        if (!Boolean.TRUE.equals(request.getPickupRequired())) {
            throw new InvalidTransitionException("Trips are only used for Pickup & Delivery requests.");
        }

        HandoverLeg leg;
        String nextStatus;
        if (ServiceStatus.PICKUP_SCHEDULED.name().equals(request.getStatus())) {
            leg = HandoverLeg.PICKUP;
            nextStatus = ServiceStatus.ON_THE_WAY_PICKUP.name();
        } else if (ServiceStatus.OUT_FOR_DELIVERY.name().equals(request.getStatus())) {
            leg = HandoverLeg.DELIVERY;
            nextStatus = ServiceStatus.ON_THE_WAY_DELIVERY.name();
        } else {
            throw new InvalidTransitionException("Cannot start trip from status: " + request.getStatus());
        }

        LocalDateTime now = LocalDateTime.now();
        request.setStatus(nextStatus);
        serviceRepository.save(request);

        TripLeg tripLeg = tripLegRepository.save(TripLeg.builder()
                .serviceRequest(request)
                .leg(leg)
                .mechanic(request.getMechanic())
                .status(TripLeg.TripStatus.ACTIVE)
                .startedAt(now)
                .build());

        jobUpdateRepository.save(JobUpdate.builder()
                .serviceRequest(request)
                .mechanic(request.getMechanic())
                .note("Mechanic started " + leg.name().toLowerCase() + " trip. Live location sharing is ON.")
                .statusAtUpdate(nextStatus)
                .createdAt(now)
                .build());

        notifyUser(request.getUser(),
                "Your mechanic " + request.getMechanic().getName() + " is on the way for "
                        + leg.name().toLowerCase() + " (SR-" + requestId + "). Track live in your portal.");

        return buildSnapshot(request, tripLeg, null);
    }

    @Transactional
    public TrackingDtos.TrackingSnapshotDto arrivedTrip(Long requestId, Long mechanicId) {
        ServiceRequest request = getRequestOrThrow(requestId);
        assertAssignedMechanic(request, mechanicId);

        HandoverLeg leg;
        String nextStatus;
        if (ServiceStatus.ON_THE_WAY_PICKUP.name().equals(request.getStatus())) {
            leg = HandoverLeg.PICKUP;
            nextStatus = ServiceStatus.ARRIVED_PICKUP.name();
        } else if (ServiceStatus.ON_THE_WAY_DELIVERY.name().equals(request.getStatus())) {
            leg = HandoverLeg.DELIVERY;
            nextStatus = ServiceStatus.ARRIVED_DELIVERY.name();
        } else {
            throw new InvalidTransitionException("Cannot mark arrived from status: " + request.getStatus());
        }

        LocalDateTime now = LocalDateTime.now();
        request.setStatus(nextStatus);
        serviceRepository.save(request);

        TripLeg tripLeg = tripLegRepository
                .findTopByServiceRequestIdAndLegOrderByStartedAtDescIdDesc(requestId, leg)
                .orElse(TripLeg.builder()
                        .serviceRequest(request)
                        .leg(leg)
                        .mechanic(request.getMechanic())
                        .startedAt(now)
                        .build());
        tripLeg.setStatus(TripLeg.TripStatus.ARRIVED);
        tripLeg.setArrivedAt(now);
        tripLeg.setEtaMinutes(0);
        tripLegRepository.save(tripLeg);

        jobUpdateRepository.save(JobUpdate.builder()
                .serviceRequest(request)
                .mechanic(request.getMechanic())
                .note("Mechanic arrived for " + leg.name().toLowerCase() + ". Live tracking stopped; awaiting condition video.")
                .statusAtUpdate(nextStatus)
                .createdAt(now)
                .build());

        notifyUser(request.getUser(),
                "Your mechanic has arrived for " + leg.name().toLowerCase() + " (SR-" + requestId + "). Condition video will be uploaded shortly.");

        return buildSnapshot(request, tripLeg, null);
    }

    @Transactional
    public TrackingDtos.TrackingSnapshotDto recordLocation(Long mechanicId, TrackingDtos.LocationUpdateRequest req) {
        validateCoordinates(req.getLat(), req.getLng());

        ServiceRequest request = getRequestOrThrow(req.getRequestId());
        assertAssignedMechanic(request, mechanicId);

        HandoverLeg activeLeg = resolveActiveTripLeg(request.getStatus());
        if (req.getLeg() != null && !activeLeg.name().equalsIgnoreCase(req.getLeg())) {
            throw new BadRequestException("Location leg does not match active trip leg: " + activeLeg);
        }

        LocalDateTime now = LocalDateTime.now();
        Optional<MechanicLocation> prev = locationRepository.findTopByMechanicIdOrderByRecordedAtDescIdDesc(mechanicId);
        if (prev.isPresent() && Duration.between(prev.get().getRecordedAt(), now).getSeconds() < MIN_UPDATE_INTERVAL_SECONDS) {
            TripLeg tripLeg = tripLegRepository
                    .findTopByServiceRequestIdAndLegOrderByStartedAtDescIdDesc(request.getId(), activeLeg)
                    .orElse(null);
            return buildSnapshot(request, tripLeg, prev.get());
        }

        MechanicLocation savedLoc = locationRepository.save(MechanicLocation.builder()
                .mechanic(request.getMechanic())
                .serviceRequest(request)
                .leg(activeLeg)
                .latitude(req.getLat())
                .longitude(req.getLng())
                .accuracy(req.getAccuracy())
                .speed(req.getSpeed())
                .heading(req.getHeading())
                .recordedAt(now)
                .build());

        Double destLat = resolveDestLat(request, activeLeg);
        Double destLng = resolveDestLng(request, activeLeg);
        Integer etaMins = null;
        if (destLat != null && destLng != null) {
            double meters = haversineMeters(req.getLat(), req.getLng(), destLat, destLng);
            double speedMps = (req.getSpeed() != null && req.getSpeed() > 2.0)
                    ? Math.min(req.getSpeed(), 18.0)
                    : 7.0; // ~25 km/h fallback urban speed
            etaMins = Math.max(1, (int) Math.ceil((meters / speedMps) / 60.0));
        }

        TripLeg tripLeg = tripLegRepository
                .findTopByServiceRequestIdAndLegOrderByStartedAtDescIdDesc(request.getId(), activeLeg)
                .orElse(null);
        if (tripLeg != null && etaMins != null) {
            tripLeg.setEtaMinutes(etaMins);
            tripLegRepository.save(tripLeg);
        }

        TrackingDtos.TrackingSnapshotDto snapshot = buildSnapshot(request, tripLeg, savedLoc);
        trackingTransport.publishLocation(snapshot);
        return snapshot;
    }

    public TrackingDtos.TrackingSnapshotDto getCustomerTracking(Long requestId, Long customerId) {
        ServiceRequest request = getRequestOrThrow(requestId);
        if (request.getUser() == null || !request.getUser().getId().equals(customerId)) {
            throw new ForbiddenException("You are not authorized to track this service request.");
        }

        if (!ServiceStatus.ON_THE_WAY_PICKUP.name().equals(request.getStatus())
                && !ServiceStatus.ON_THE_WAY_DELIVERY.name().equals(request.getStatus())) {
            return TrackingDtos.TrackingSnapshotDto.builder()
                    .requestId(requestId)
                    .tripStatus("INACTIVE")
                    .stale(false)
                    .build();
        }

        HandoverLeg leg = resolveActiveTripLeg(request.getStatus());
        TripLeg tripLeg = tripLegRepository
                .findTopByServiceRequestIdAndLegOrderByStartedAtDescIdDesc(requestId, leg)
                .orElse(null);
        MechanicLocation latest = locationRepository
                .findTopByServiceRequestIdAndLegOrderByRecordedAtDescIdDesc(requestId, leg)
                .orElse(null);

        return buildSnapshot(request, tripLeg, latest);
    }

    public List<TrackingDtos.TrackingSnapshotDto> getAdminActiveTracking() {
        List<TripLeg> activeLegs = tripLegRepository.findByStatusWithDetails(TripLeg.TripStatus.ACTIVE);
        return activeLegs.stream()
                .map(tl -> {
                    MechanicLocation latest = locationRepository
                            .findTopByServiceRequestIdAndLegOrderByRecordedAtDescIdDesc(
                                    tl.getServiceRequest().getId(), tl.getLeg())
                            .orElse(null);
                    return buildSnapshot(tl.getServiceRequest(), tl, latest);
                })
                .toList();
    }

    @Scheduled(cron = "0 30 3 * * *")
    @Transactional
    public void cleanupExpiredLocations() {
        LocalDateTime cutoff = LocalDateTime.now().minusDays(Math.max(1, retentionDays));
        locationRepository.deleteOlderThan(cutoff);
    }

    private TrackingDtos.TrackingSnapshotDto buildSnapshot(
            ServiceRequest request,
            TripLeg tripLeg,
            MechanicLocation loc
    ) {
        HandoverLeg leg = tripLeg != null ? tripLeg.getLeg()
                : (request.getPickedUpAt() == null ? HandoverLeg.PICKUP : HandoverLeg.DELIVERY);
        Double destLat = resolveDestLat(request, leg);
        Double destLng = resolveDestLng(request, leg);
        String destAddr = leg == HandoverLeg.PICKUP
                ? (request.getPickupAddressSnapshot() != null ? request.getPickupAddressSnapshot() : request.getPickupAddress())
                : (request.getDeliveryAddressSnapshot() != null ? request.getDeliveryAddressSnapshot() : request.getPickupAddressSnapshot());

        Long secondsSince = null;
        boolean stale = false;
        if (loc != null) {
            secondsSince = Math.max(0L, Duration.between(loc.getRecordedAt(), LocalDateTime.now()).getSeconds());
            stale = secondsSince > staleSeconds;
        } else if (tripLeg != null && tripLeg.getStartedAt() != null) {
            secondsSince = Math.max(0L, Duration.between(tripLeg.getStartedAt(), LocalDateTime.now()).getSeconds());
            stale = secondsSince > staleSeconds;
        }

        Double distanceMeters = null;
        if (loc != null && destLat != null && destLng != null) {
            distanceMeters = haversineMeters(loc.getLatitude(), loc.getLongitude(), destLat, destLng);
        }

        String carLabel = request.getCar() != null ? (request.getCar().getBrand() + " " + request.getCar().getModel()) : "Vehicle";

        return TrackingDtos.TrackingSnapshotDto.builder()
                .requestId(request.getId())
                .leg(leg.name())
                .tripStatus(tripLeg != null ? tripLeg.getStatus().name() : "ACTIVE")
                .startedAt(tripLeg != null ? tripLeg.getStartedAt() : null)
                .arrivedAt(tripLeg != null ? tripLeg.getArrivedAt() : null)
                .mechanicId(request.getMechanic() != null ? request.getMechanic().getId() : null)
                .mechanicName(request.getMechanic() != null ? request.getMechanic().getName() : null)
                .mechanicPhone(request.getMechanic() != null ? request.getMechanic().getPhone() : null)
                .mechanicLat(loc != null ? loc.getLatitude() : null)
                .mechanicLng(loc != null ? loc.getLongitude() : null)
                .accuracy(loc != null ? loc.getAccuracy() : null)
                .speed(loc != null ? loc.getSpeed() : null)
                .heading(loc != null ? loc.getHeading() : null)
                .lastUpdatedAt(loc != null ? loc.getRecordedAt() : null)
                .secondsSinceUpdate(secondsSince)
                .stale(stale)
                .destLat(destLat)
                .destLng(destLng)
                .destAddress(destAddr)
                .etaMinutes(tripLeg != null ? tripLeg.getEtaMinutes() : null)
                .distanceMeters(distanceMeters)
                .carLabel(carLabel)
                .build();
    }

    private HandoverLeg resolveActiveTripLeg(String status) {
        if (ServiceStatus.ON_THE_WAY_PICKUP.name().equals(status)) return HandoverLeg.PICKUP;
        if (ServiceStatus.ON_THE_WAY_DELIVERY.name().equals(status)) return HandoverLeg.DELIVERY;
        throw new InvalidTransitionException("No active trip for current status: " + status);
    }

    private Double resolveDestLat(ServiceRequest r, HandoverLeg leg) {
        return leg == HandoverLeg.PICKUP ? r.getPickupLatitude()
                : (r.getDeliveryLatitude() != null ? r.getDeliveryLatitude() : r.getPickupLatitude());
    }

    private Double resolveDestLng(ServiceRequest r, HandoverLeg leg) {
        return leg == HandoverLeg.PICKUP ? r.getPickupLongitude()
                : (r.getDeliveryLongitude() != null ? r.getDeliveryLongitude() : r.getPickupLongitude());
    }

    private void validateCoordinates(Double lat, Double lng) {
        if (lat == null || lng == null || lat.isNaN() || lng.isNaN()
                || lat < -90.0 || lat > 90.0 || lng < -180.0 || lng > 180.0) {
            throw new BadRequestException("Invalid GPS coordinates.");
        }
    }

    private ServiceRequest getRequestOrThrow(Long id) {
        return serviceRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Service request not found: " + id));
    }

    private void assertAssignedMechanic(ServiceRequest request, Long mechanicId) {
        if (request.getMechanic() == null || !request.getMechanic().getId().equals(mechanicId)) {
            throw new ForbiddenException("You are not the assigned mechanic for this request.");
        }
    }

    private void notifyUser(User user, String message) {
        if (user == null) return;
        notificationRepository.save(Notification.builder()
                .user(user)
                .message(message)
                .isRead(false)
                .createdAt(LocalDateTime.now())
                .build());
    }

    private static double haversineMeters(double lat1, double lon1, double lat2, double lon2) {
        double r = 6371000.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
}
