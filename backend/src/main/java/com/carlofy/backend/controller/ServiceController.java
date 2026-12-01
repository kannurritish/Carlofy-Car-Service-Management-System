package com.carlofy.backend.controller;

import com.carlofy.backend.dto.CreateServiceRequestDto;
import com.carlofy.backend.dto.ReviewRequest;
import com.carlofy.backend.dto.ServiceJobDetailResponse;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ForbiddenException;
import com.carlofy.backend.exception.InvalidTransitionException;
import com.carlofy.backend.exception.ResourceNotFoundException;
import com.carlofy.backend.model.*;
import com.carlofy.backend.repository.*;
import com.carlofy.backend.security.CustomUserDetails;
import com.carlofy.backend.service.LogisticsService;
import com.carlofy.backend.service.PaymentService;
import com.carlofy.backend.service.PickupOtpService;
import com.carlofy.backend.service.ServiceCatalogService;
import com.carlofy.backend.service.ServiceWorkflowService;
import com.carlofy.backend.service.SlotService;
import com.carlofy.backend.service.VisualAnalysisService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;

@RestController
@RequestMapping({"/api/services", "/api/service-requests"})
@RequiredArgsConstructor
public class ServiceController {

    private final ServiceRepository serviceRepository;
    private final UserRepository userRepository;
    private final CarRepository carRepository;
    private final AddressRepository addressRepository;
    private final ReviewRepository reviewRepository;
    private final ServicePackageRepository packageRepository;
    private final SlotService slotService;
    private final ServiceCatalogService catalogService;
    private final LogisticsService logisticsService;
    private final PickupOtpService pickupOtpService;
    private final PaymentService paymentService;
    private final VisualAnalysisService visualAnalysisService;
    private final ServiceWorkflowService workflowService;

    @PersistenceContext
    private EntityManager entityManager;

    @GetMapping("/my")
    @PreAuthorize("hasRole('CUSTOMER')")
    public List<ServiceRequest> getMyRequests(@AuthenticationPrincipal CustomUserDetails currentUser) {
        User user = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        List<ServiceRequest> list = serviceRepository.findByUser(user);
        pickupOtpService.attachOtpSummaries(list);
        paymentService.attachPaymentSummaries(list);
        return list;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('CUSTOMER', 'ADMIN')")
    @Transactional
    public ServiceRequest createRequest(
            @RequestBody CreateServiceRequestDto payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        User actor = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        User owner = actor;
        if (payload.getUser() != null && payload.getUser().getId() != null && actor.getRole() == User.Role.ADMIN) {
            owner = userRepository.findById(payload.getUser().getId()).orElse(actor);
        }

        Long carId = payload.getVehicleId() != null
                ? payload.getVehicleId()
                : (payload.getCar() != null ? payload.getCar().getId() : null);
        if (carId == null) {
            throw new BadRequestException("Please select a vehicle.");
        }

        Car car = carRepository.findById(carId)
                .orElseThrow(() -> new ResourceNotFoundException("Vehicle not found: " + carId));
        if (actor.getRole() == User.Role.CUSTOMER && !car.getUser().getId().equals(actor.getId())) {
            throw new ForbiddenException("You can only book services for your own vehicles.");
        }

        if (!StringUtils.hasText(payload.getBookingDate())
                || (payload.getSlotId() == null && !StringUtils.hasText(payload.getBookingTime()))) {
            throw new BadRequestException("Booking date and time slot are required.");
        }

        LocalDate bookingDate = LocalDate.parse(payload.getBookingDate().trim());
        ServiceSlot reservedSlot = slotService.reserveAndValidateSlot(
                payload.getSlotId(), payload.getBookingTime(), bookingDate, null);
        String bookingTime = reservedSlot.getLabel();

        boolean pickupRequired = Boolean.TRUE.equals(payload.getPickupRequired())
                || "PICKUP_DELIVERY".equalsIgnoreCase(payload.getDropoffType());
        String dropoffType = pickupRequired ? "PICKUP_DELIVERY" : "SELF_DROPOFF";

        Address pickupAddr = null;
        Address deliveryAddr = null;
        if (pickupRequired) {
            if (payload.getPickupAddressId() != null) {
                pickupAddr = addressRepository.findById(payload.getPickupAddressId())
                        .orElseThrow(() -> new ResourceNotFoundException("Pickup address not found."));
                if (!pickupAddr.getUser().getId().equals(owner.getId()) || Boolean.TRUE.equals(pickupAddr.getArchived())) {
                    throw new ForbiddenException("Selected pickup address does not belong to you.");
                }
            } else if (!StringUtils.hasText(payload.getPickupAddress())) {
                throw new BadRequestException("Please select or add a pickup address for Free Pickup & Delivery.");
            }

            if (payload.getDeliveryAddressId() != null) {
                if (pickupAddr != null && payload.getDeliveryAddressId().equals(pickupAddr.getId())) {
                    deliveryAddr = pickupAddr;
                } else {
                    deliveryAddr = addressRepository.findById(payload.getDeliveryAddressId())
                            .orElseThrow(() -> new ResourceNotFoundException("Delivery address not found."));
                    if (!deliveryAddr.getUser().getId().equals(owner.getId()) || Boolean.TRUE.equals(deliveryAddr.getArchived())) {
                        throw new ForbiddenException("Selected delivery address does not belong to you.");
                    }
                }
            } else {
                deliveryAddr = pickupAddr;
            }
        }

        String formattedPickup = pickupAddr != null
                ? pickupAddr.formatFullAddress()
                : (StringUtils.hasText(payload.getPickupAddress()) ? payload.getPickupAddress().trim() : null);
        String formattedDelivery = deliveryAddr != null
                ? deliveryAddr.formatFullAddress()
                : formattedPickup;

        Long verifiedRebookedFromId = null;
        if (payload.getRebookedFromRequestId() != null) {
            ServiceRequest sourceReq = serviceRepository.findById(payload.getRebookedFromRequestId())
                    .orElseThrow(() -> new ResourceNotFoundException("Original service request not found: " + payload.getRebookedFromRequestId()));
            if (sourceReq.getUser() == null || !sourceReq.getUser().getId().equals(owner.getId())) {
                throw new ForbiddenException("You can only rebook your own service requests.");
            }
            verifiedRebookedFromId = sourceReq.getId();
        }

        ServiceRequest sr = ServiceRequest.builder()
                .user(owner)
                .car(car)
                .requestDate(LocalDate.now())
                .bookingDate(bookingDate)
                .bookingTime(bookingTime)
                .slot(reservedSlot)
                .slotDate(bookingDate)
                .status(ServiceStatus.REQUESTED.name())
                .estimateStatus(ServiceRequest.EstimateStatus.NONE)
                .mechanic(null)
                .assignedAt(null)
                .faultVerified(false)
                .rescheduleCount(0)
                .rebookedFromRequestId(verifiedRebookedFromId)
                .customerNotes(payload.getCustomerNotes())
                .dropoffType(dropoffType)
                .pickupRequired(pickupRequired)
                .pickupAddress(formattedPickup)
                .pickupAddressId(pickupAddr != null ? pickupAddr.getId() : null)
                .deliveryAddressId(deliveryAddr != null ? deliveryAddr.getId() : null)
                .pickupAddressSnapshot(formattedPickup)
                .pickupContactName(pickupAddr != null ? pickupAddr.getContactName() : owner.getName())
                .pickupContactPhone(pickupAddr != null ? pickupAddr.getContactPhone() : owner.getPhone())
                .pickupInstructions(pickupAddr != null ? pickupAddr.getInstructions() : null)
                .pickupLatitude(pickupAddr != null ? pickupAddr.getLatitude() : null)
                .pickupLongitude(pickupAddr != null ? pickupAddr.getLongitude() : null)
                .deliveryAddressSnapshot(formattedDelivery)
                .deliveryContactName(deliveryAddr != null ? deliveryAddr.getContactName() : (pickupAddr != null ? pickupAddr.getContactName() : owner.getName()))
                .deliveryContactPhone(deliveryAddr != null ? deliveryAddr.getContactPhone() : (pickupAddr != null ? pickupAddr.getContactPhone() : owner.getPhone()))
                .deliveryInstructions(deliveryAddr != null ? deliveryAddr.getInstructions() : null)
                .deliveryLatitude(deliveryAddr != null ? deliveryAddr.getLatitude() : null)
                .deliveryLongitude(deliveryAddr != null ? deliveryAddr.getLongitude() : null)
                .items(new ArrayList<>())
                .build();

        // Resolve package items (guided 3-step flow) OR legacy serviceType
        if (payload.getItems() != null && !payload.getItems().isEmpty()) {
            double totalEstimate = 0.0;
            List<String> packageNames = new ArrayList<>();

            for (CreateServiceRequestDto.ItemDto itemDto : payload.getItems()) {
                if (itemDto.getPackageId() == null) continue;
                ServicePackage pkg = packageRepository.findById(itemDto.getPackageId())
                        .orElseThrow(() -> new ResourceNotFoundException("Service package not found: " + itemDto.getPackageId()));
                int qty = (itemDto.getQuantity() != null && itemDto.getQuantity() > 0) ? itemDto.getQuantity() : 1;
                double unitPrice = catalogService.resolvePrice(pkg, car).offerPrice();

                sr.getItems().add(ServiceRequestItem.builder()
                        .serviceRequest(sr)
                        .servicePackage(pkg)
                        .quantity(qty)
                        .priceAtBooking(unitPrice)
                        .build());

                totalEstimate += unitPrice * qty;
                packageNames.add(qty > 1 ? pkg.getName() + " x" + qty : pkg.getName());
            }

            if (sr.getItems().isEmpty()) {
                throw new BadRequestException("Select at least one service package.");
            }

            String summary = packageNames.size() <= 2
                    ? String.join(", ", packageNames)
                    : packageNames.stream().limit(2).collect(Collectors.joining(", ")) + " +" + (packageNames.size() - 2) + " more";
            sr.setServiceType(summary);
            sr.setCost(Math.round(totalEstimate * 100.0) / 100.0);
        } else if (StringUtils.hasText(payload.getServiceType())) {
            sr.setServiceType(payload.getServiceType().trim());
            sr.setCost(payload.getCost());
        } else {
            throw new BadRequestException("Please select at least one service package.");
        }

        ServiceRequest saved = serviceRepository.save(sr);

        // Optional Pickup & Delivery scheduling
        if (Boolean.TRUE.equals(sr.getPickupRequired()) && StringUtils.hasText(sr.getPickupAddressSnapshot())) {
            LocalDateTime scheduledDt = reservedSlot.getStartTime() != null
                    ? LocalDateTime.of(bookingDate, reservedSlot.getStartTime())
                    : parseSlotDateTime(bookingDate, bookingTime);
            LogisticsRequest lr = logisticsService.createLogistics(
                    saved.getId(), "PICKUP", sr.getPickupAddressSnapshot(), scheduledDt,
                    sr.getPickupLatitude(), sr.getPickupLongitude());
            saved.setLogistics(lr);
        }

        // Optional fault video upload (Visual Diagnostics)
        if (payload.getFaultVideo() != null && StringUtils.hasText(payload.getFaultVideo().getFileUrl())) {
            String symptom = StringUtils.hasText(payload.getFaultVideo().getSymptomType())
                    ? payload.getFaultVideo().getSymptomType()
                    : "OTHER";
            String fileName = StringUtils.hasText(payload.getFaultVideo().getFileName())
                    ? payload.getFaultVideo().getFileName()
                    : "symptom-video.mp4";
            visualAnalysisService.analyzeVideo(car.getId(), owner, symptom, fileName, payload.getFaultVideo().getFileUrl());
        }

        return saved;
    }

    private LocalDateTime parseSlotDateTime(LocalDate date, String timeStr) {
        try {
            LocalTime t = LocalTime.parse(timeStr.toUpperCase(Locale.ENGLISH), DateTimeFormatter.ofPattern("hh:mm a", Locale.ENGLISH));
            return LocalDateTime.of(date, t);
        } catch (Exception e) {
            return date.atTime(9, 0);
        }
    }

    @GetMapping("/all")
    @PreAuthorize("hasRole('ADMIN')")
    public List<ServiceRequest> getAllRequests(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String carModel,
            @RequestParam(required = false) LocalDate startDate,
            @RequestParam(required = false) LocalDate endDate
    ) {
        List<ServiceRequest> results = (status == null && carModel == null && startDate == null && endDate == null)
                ? serviceRepository.findByOrderByRequestDateDesc()
                : serviceRepository.findWithFilters(
                        (status != null && !status.isEmpty()) ? status : null,
                        (carModel != null && !carModel.isEmpty()) ? carModel : null,
                        startDate,
                        endDate
                );
        pickupOtpService.attachOtpSummaries(results);
        paymentService.attachPaymentSummaries(results);
        return results;
    }

    @GetMapping("/{id}/details")
    @PreAuthorize("hasAnyRole('CUSTOMER', 'MECHANIC', 'ADMIN')")
    public ServiceJobDetailResponse getRequestDetails(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return workflowService.getJobDetails(id, currentUser);
    }

    @GetMapping("/{id}/updates")
    @PreAuthorize("hasAnyRole('CUSTOMER', 'MECHANIC', 'ADMIN')")
    public List<JobUpdate> getRequestUpdates(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return workflowService.getJobUpdatesForActor(id, currentUser);
    }

    @PostMapping("/{id}/estimate/approve")
    @PreAuthorize("hasRole('CUSTOMER')")
    public ServiceRequest approveEstimate(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return workflowService.decideEstimate(id, currentUser.getId(), true);
    }

    @PostMapping("/{id}/estimate/reject")
    @PreAuthorize("hasRole('CUSTOMER')")
    public ServiceRequest rejectEstimate(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return workflowService.decideEstimate(id, currentUser.getId(), false);
    }

    @PostMapping("/{id}/review")
    @PreAuthorize("hasRole('CUSTOMER')")
    public Review submitReview(
            @PathVariable Long id,
            @Valid @RequestBody ReviewRequest reviewRequest,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return workflowService.submitReview(id, currentUser.getId(), reviewRequest);
    }

    @GetMapping("/{id}/review")
    @PreAuthorize("hasAnyRole('CUSTOMER', 'MECHANIC', 'ADMIN')")
    public ResponseEntity<Review> getReview(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        ServiceRequest request = workflowService.getRequestOrThrow(id);
        workflowService.assertCanViewRequest(request, currentUser);
        return reviewRepository.findByServiceRequestId(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('CUSTOMER', 'ADMIN')")
    @Transactional
    public ResponseEntity<?> deleteRequest(@PathVariable Long id, @AuthenticationPrincipal CustomUserDetails currentUser) {
        ServiceRequest request = workflowService.getRequestOrThrow(id);
        boolean isAdmin = "ADMIN".equals(currentUser.getRole());

        if (!isAdmin) {
            if (request.getUser() == null || !request.getUser().getId().equals(currentUser.getId())) {
                throw new ForbiddenException("You do not have permission to delete this service request.");
            }
            if (!ServiceStatus.REQUESTED.name().equals(request.getStatus())
                    && !ServiceStatus.CLOSED.name().equals(request.getStatus())) {
                throw new InvalidTransitionException("Customers can only delete requests in REQUESTED or CLOSED status.");
            }
        }

        // Unlink nullable references and remove child records before deleting the parent ServiceRequest
        entityManager.createQuery("UPDATE SupportTicket t SET t.serviceRequest = null WHERE t.serviceRequest.id = :id")
                .setParameter("id", id).executeUpdate();
        entityManager.createQuery("UPDATE SosRequest s SET s.convertedRequestId = null WHERE s.convertedRequestId = :id")
                .setParameter("id", id).executeUpdate();

        entityManager.createQuery("DELETE FROM RescheduleHistory h WHERE h.serviceRequest.id = :id")
                .setParameter("id", id).executeUpdate();
        entityManager.createQuery("DELETE FROM JobUpdate j WHERE j.serviceRequest.id = :id")
                .setParameter("id", id).executeUpdate();
        entityManager.createQuery("DELETE FROM LogisticsRequest l WHERE l.serviceRequest.id = :id")
                .setParameter("id", id).executeUpdate();
        entityManager.createQuery("DELETE FROM Payment p WHERE p.serviceRequest.id = :id")
                .setParameter("id", id).executeUpdate();
        entityManager.createQuery("DELETE FROM PickupOtp o WHERE o.serviceRequest.id = :id")
                .setParameter("id", id).executeUpdate();
        entityManager.createQuery("DELETE FROM OtpAuditLog a WHERE a.requestId = :id")
                .setParameter("id", id).executeUpdate();
        entityManager.createQuery("DELETE FROM RepairProof r WHERE r.serviceRequest.id = :id")
                .setParameter("id", id).executeUpdate();
        entityManager.createQuery("DELETE FROM Review rv WHERE rv.serviceRequest.id = :id")
                .setParameter("id", id).executeUpdate();
        entityManager.createQuery("DELETE FROM ServiceRequestItem i WHERE i.serviceRequest.id = :id")
                .setParameter("id", id).executeUpdate();

        entityManager.flush();
        entityManager.clear();

        ServiceRequest managed = serviceRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Service request not found: " + id));
        serviceRepository.delete(managed);
        return ResponseEntity.ok().build();
    }
}
