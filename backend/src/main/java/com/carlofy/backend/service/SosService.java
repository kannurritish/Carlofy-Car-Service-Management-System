package com.carlofy.backend.service;

import com.carlofy.backend.dto.SosDtos;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ForbiddenException;
import com.carlofy.backend.exception.InvalidTransitionException;
import com.carlofy.backend.exception.ResourceNotFoundException;
import com.carlofy.backend.model.*;
import com.carlofy.backend.repository.*;
import com.carlofy.backend.security.CustomUserDetails;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.*;

@Service
@RequiredArgsConstructor
public class SosService {

    private static final List<SosStatus> TERMINAL_STATUSES = List.of(SosStatus.CLOSED, SosStatus.CANCELLED);
    private static final Path SOS_MEDIA_DIR = Paths.get("uploads", "sos").toAbsolutePath().normalize();

    private final SosServiceRepository sosServiceRepository;
    private final SosRequestRepository sosRequestRepository;
    private final SosRequestMediaRepository mediaRepository;
    private final SosStatusHistoryRepository historyRepository;
    private final UserRepository userRepository;
    private final CarRepository carRepository;
    private final ServiceRepository serviceRepository;
    private final ServiceSlotRepository slotRepository;
    private final NotificationRepository notificationRepository;
    private final SosPaymentService sosPaymentService;

    @Autowired(required = false)
    private JavaMailSender mailSender;

    @Autowired(required = false)
    private SupabaseStorageService supabaseStorageService;

    @Value("${app.sos.unassigned-alert-minutes:5}")
    private int unassignedAlertMinutes = 5;

    @Value("${app.sos.unaccepted-timeout-minutes:5}")
    private int unacceptedTimeoutMinutes = 5;

    @Value("${spring.mail.username:}")
    private String mailUsername = "";

    @Value("${app.sms.enabled:false}")
    private boolean smsEnabled = false;

    public int getUnassignedAlertMinutes() {
        return Math.max(1, unassignedAlertMinutes);
    }

    public int getUnacceptedTimeoutMinutes() {
        return Math.max(1, unacceptedTimeoutMinutes);
    }

    // ------------------------------------------------------------------
    // SOS Catalog (Customer view + Admin Pricing Control CRUD)
    // ------------------------------------------------------------------

    @Transactional(readOnly = true)
    public List<SosDtos.SosServiceDto> listActiveServices() {
        return sosServiceRepository.findByActiveTrueOrderByIdAsc().stream()
                .map(this::toServiceDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<SosDtos.SosServiceDto> listAllServicesForAdmin() {
        return sosServiceRepository.findAllByOrderByIdAsc().stream()
                .map(this::toServiceDto)
                .toList();
    }

    @Transactional
    public SosDtos.SosServiceDto createServiceAdmin(SosDtos.SosServiceSaveRequest req) {
        validateServiceSave(req);
        if (sosServiceRepository.findByNameIgnoreCase(req.getName().trim()).isPresent()) {
            throw new BadRequestException("An SOS service named '" + req.getName().trim() + "' already exists.");
        }
        SosServiceEntity saved = sosServiceRepository.save(SosServiceEntity.builder()
                .name(req.getName().trim())
                .iconUrl(StringUtils.hasText(req.getIconUrl()) ? req.getIconUrl().trim() : "sos")
                .description(req.getDescription() != null ? req.getDescription().trim() : "")
                .basePrice(req.getBasePrice() != null ? req.getBasePrice() : 499.0)
                .durationText(req.getDurationText() != null ? req.getDurationText().trim() : "25 - 45 mins")
                .inclusions(req.getInclusions() != null ? req.getInclusions().trim() : "")
                .availableFrom(StringUtils.hasText(req.getAvailableFrom()) ? req.getAvailableFrom().trim() : "00:00")
                .availableTo(StringUtils.hasText(req.getAvailableTo()) ? req.getAvailableTo().trim() : "23:59")
                .active(req.getActive() == null || req.getActive())
                .build());
        return toServiceDto(saved);
    }

    @Transactional
    public SosDtos.SosServiceDto updateServiceAdmin(Long id, SosDtos.SosServiceSaveRequest req) {
        validateServiceSave(req);
        SosServiceEntity entity = sosServiceRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("SOS service not found: " + id));
        entity.setName(req.getName().trim());
        if (StringUtils.hasText(req.getIconUrl())) entity.setIconUrl(req.getIconUrl().trim());
        entity.setDescription(req.getDescription() != null ? req.getDescription().trim() : "");
        if (req.getBasePrice() != null && req.getBasePrice() >= 0) entity.setBasePrice(req.getBasePrice());
        entity.setDurationText(req.getDurationText() != null ? req.getDurationText().trim() : "");
        entity.setInclusions(req.getInclusions() != null ? req.getInclusions().trim() : "");
        if (StringUtils.hasText(req.getAvailableFrom())) entity.setAvailableFrom(req.getAvailableFrom().trim());
        if (StringUtils.hasText(req.getAvailableTo())) entity.setAvailableTo(req.getAvailableTo().trim());
        if (req.getActive() != null) entity.setActive(req.getActive());
        return toServiceDto(sosServiceRepository.save(entity));
    }

    @Transactional
    public SosDtos.SosServiceDto toggleServiceActiveAdmin(Long id) {
        SosServiceEntity entity = sosServiceRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("SOS service not found: " + id));
        entity.setActive(!Boolean.TRUE.equals(entity.getActive()));
        return toServiceDto(sosServiceRepository.save(entity));
    }

    // ------------------------------------------------------------------
    // Customer Endpoints
    // ------------------------------------------------------------------

    @Transactional
    public SosDtos.SosRequestDto createCustomerSosRequest(
            Long vehicleId,
            Long sosServiceId,
            Double latitude,
            Double longitude,
            String addressText,
            String contactPhone,
            String callbackPreference,
            String notes,
            List<MultipartFile> files,
            CustomUserDetails currentUser) {
        User customer = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));

        if (sosRequestRepository.existsByCustomerIdAndStatusNotIn(customer.getId(), TERMINAL_STATUSES)) {
            throw new BadRequestException("You already have an active SOS request. Track or resolve it before submitting another.");
        }

        if (vehicleId == null) {
            throw new BadRequestException("Vehicle selection is required for an SOS request.");
        }
        Car vehicle = carRepository.findById(vehicleId)
                .orElseThrow(() -> new ResourceNotFoundException("Vehicle not found: " + vehicleId));
        if (vehicle.getUser() == null || !vehicle.getUser().getId().equals(customer.getId())) {
            throw new ForbiddenException("You can only request SOS help for your own vehicle.");
        }

        if (sosServiceId == null) {
            throw new BadRequestException("Emergency service selection is required.");
        }
        SosServiceEntity service = sosServiceRepository.findById(sosServiceId)
                .orElseThrow(() -> new ResourceNotFoundException("SOS service not found: " + sosServiceId));
        if (!Boolean.TRUE.equals(service.getActive())) {
            throw new BadRequestException("Selected SOS service is currently disabled.");
        }

        if (!StringUtils.hasText(contactPhone)) {
            throw new BadRequestException("Contact phone number is required so our mechanic can reach you.");
        }
        if ((latitude == null || longitude == null) && !StringUtils.hasText(addressText)) {
            throw new BadRequestException("Location coordinates or breakdown address is required.");
        }
        String resolvedAddress = StringUtils.hasText(addressText)
                ? addressText.trim()
                : String.format(Locale.ENGLISH, "GPS Location (%.5f, %.5f)", latitude, longitude);

        boolean autoFlagTowing = service.getName() != null && service.getName().toLowerCase(Locale.ENGLISH).contains("towing");

        SosRequest sos = sosRequestRepository.save(SosRequest.builder()
                .customer(customer)
                .vehicle(vehicle)
                .sosService(service)
                .latitude(latitude)
                .longitude(longitude)
                .addressText(resolvedAddress)
                .contactPhone(contactPhone.trim())
                .callbackPreference(StringUtils.hasText(callbackPreference) ? callbackPreference.trim() : "15 mins")
                .notes(StringUtils.hasText(notes) ? notes.trim() : null)
                .needsTowing(autoFlagTowing)
                .needsGarage(false)
                .status(SosStatus.SOS_REQUESTED)
                .paymentStatus("PENDING")
                .createdAt(LocalDateTime.now())
                .build());

        if (files != null) {
            for (MultipartFile file : files) {
                if (file == null || file.isEmpty()) continue;
                saveUploadedMedia(sos, file, customer);
            }
        }

        logHistory(sos, SosStatus.SOS_REQUESTED.name(), customer,
                "Emergency SOS requested for " + service.getName() + " (" + vehicle.getBrand() + " " + vehicle.getModel() + ").");

        notifyAdmins(
                "URGENT SOS #" + sos.getId() + ": " + service.getName() + " requested by " + customer.getName()
                        + " (" + sos.getContactPhone() + ") for " + vehicle.getBrand() + " " + vehicle.getModel()
                        + " at " + resolvedAddress + "."
        );

        notifyCustomer(sos, "SOS Request #" + sos.getId() + " received for " + service.getName()
                + ". Waiting for a mechanic to be assigned.");

        return toRequestDto(sos, "CUSTOMER");
    }

    @Transactional(readOnly = true)
    public List<SosDtos.SosRequestDto> getCustomerMyRequests(CustomUserDetails currentUser) {
        return sosRequestRepository.findByCustomerIdOrderByCreatedAtDesc(currentUser.getId()).stream()
                .map(r -> toRequestDto(r, "CUSTOMER"))
                .toList();
    }

    @Transactional(readOnly = true)
    public SosDtos.SosRequestDto getCustomerRequestById(Long id, CustomUserDetails currentUser) {
        SosRequest sos = getSosOrThrow(id);
        if (!sos.getCustomer().getId().equals(currentUser.getId())) {
            throw new ForbiddenException("You do not own this SOS request.");
        }
        return toRequestDto(sos, "CUSTOMER");
    }

    @Transactional
    public SosDtos.SosRequestDto cancelCustomerRequest(Long id, String reason, CustomUserDetails currentUser) {
        SosRequest sos = getSosOrThrow(id);
        if (!sos.getCustomer().getId().equals(currentUser.getId())) {
            throw new ForbiddenException("You do not own this SOS request.");
        }
        if (sos.getStatus() != SosStatus.SOS_REQUESTED
                && sos.getStatus() != SosStatus.ASSIGNED
                && sos.getStatus() != SosStatus.ACCEPTED) {
            throw new InvalidTransitionException(
                    "SOS request can only be cancelled before the mechanic is ON_THE_WAY. Current status: " + sos.getStatus());
        }

        User customer = sos.getCustomer();
        User previousMechanic = sos.getAssignedMechanic();

        sos.setStatus(SosStatus.CANCELLED);
        sosRequestRepository.save(sos);

        String note = "Cancelled by customer" + (StringUtils.hasText(reason) ? ": " + reason.trim() : ".");
        logHistory(sos, SosStatus.CANCELLED.name(), customer, note);

        notifyCustomer(sos, "Your SOS request #" + sos.getId() + " has been cancelled.");
        notifyAdmins("SOS #" + sos.getId() + " was cancelled by customer " + customer.getName() + ".");
        if (previousMechanic != null) {
            saveNotification(previousMechanic, "SOS #" + sos.getId() + " has been cancelled by the customer.");
        }
        return toRequestDto(sos, "CUSTOMER");
    }

    @Transactional
    public SosDtos.SosRequestDto decideExtraWork(Long id, boolean approve, CustomUserDetails currentUser) {
        SosRequest sos = getSosOrThrow(id);
        if (!sos.getCustomer().getId().equals(currentUser.getId())) {
            throw new ForbiddenException("You do not own this SOS request.");
        }
        if (sos.getExtraWorkCost() == null || sos.getExtraWorkCost() <= 0) {
            throw new BadRequestException("There is no extra work charge pending approval.");
        }
        sos.setExtraWorkApproved(approve);
        sosRequestRepository.save(sos);

        logHistory(sos, sos.getStatus().name(), sos.getCustomer(),
                approve
                        ? String.format("Customer approved extra work (₹%.0f): %s", sos.getExtraWorkCost(), sos.getExtraWorkDescription())
                        : "Customer declined extra work: " + sos.getExtraWorkDescription());

        if (sos.getAssignedMechanic() != null) {
            saveNotification(sos.getAssignedMechanic(),
                    "Customer " + (approve ? "APPROVED" : "DECLINED") + " extra work on SOS #" + sos.getId() + ".");
        }
        return toRequestDto(sos, "CUSTOMER");
    }

    // ------------------------------------------------------------------
    // Admin Dispatch
    // ------------------------------------------------------------------

    @Transactional(readOnly = true)
    public SosDtos.AdminSosDashboardResponse getAdminDashboard(Long referenceSosId) {
        List<SosRequest> all = sosRequestRepository.findAllByOrderByCreatedAtAsc();
        List<SosDtos.SosRequestDto> dtos = all.stream()
                .map(r -> toRequestDto(r, "ADMIN"))
                .toList();

        Double refLat = null;
        Double refLng = null;
        if (referenceSosId != null) {
            SosRequest ref = sosRequestRepository.findById(referenceSosId).orElse(null);
            if (ref != null) {
                refLat = ref.getLatitude();
                refLng = ref.getLongitude();
            }
        }
        List<SosDtos.AssignMechanicOptionDto> mechanics = getAvailableMechanicsSorted(refLat, refLng);

        return SosDtos.AdminSosDashboardResponse.builder()
                .unassignedAlertMinutes(getUnassignedAlertMinutes())
                .unacceptedTimeoutMinutes(getUnacceptedTimeoutMinutes())
                .requests(dtos)
                .availableMechanics(mechanics)
                .build();
    }

    @Transactional
    public SosDtos.SosRequestDto assignMechanicAdmin(Long sosId, Long mechanicId, Integer etaMinutes,
                                                      boolean adminOverride, CustomUserDetails actor) {
        if (mechanicId == null) {
            throw new BadRequestException("mechanicId is required.");
        }
        SosRequest sos = getSosOrThrow(sosId);
        if (sos.getStatus() != SosStatus.SOS_REQUESTED
                && sos.getStatus() != SosStatus.ASSIGNED
                && sos.getStatus() != SosStatus.ACCEPTED) {
            throw new InvalidTransitionException(
                    "Mechanic can only be assigned when status is SOS_REQUESTED, ASSIGNED, or ACCEPTED. Current: " + sos.getStatus());
        }

        User mechanic = userRepository.findById(mechanicId)
                .orElseThrow(() -> new ResourceNotFoundException("Mechanic not found: " + mechanicId));
        if (mechanic.getRole() != User.Role.MECHANIC || mechanic.getApprovalStatus() != User.ApprovalStatus.APPROVED) {
            throw new BadRequestException("Mechanic must be APPROVED before handling SOS requests.");
        }

        // NULL availability treated as available; only reject explicit false unless admin overrides
        boolean effectivelyAvailable = !Boolean.FALSE.equals(mechanic.getAvailability());
        if (!effectivelyAvailable && !adminOverride) {
            throw new BadRequestException("Selected mechanic is currently marked unavailable. Use the override option to assign anyway.");
        }

        User adminUser = userRepository.findById(actor.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Admin not found"));

        Integer resolvedEta = etaMinutes;
        if (resolvedEta == null) {
            Double distKm = computeDistanceKm(sos.getLatitude(), sos.getLongitude(), mechanic.getLastLatitude(), mechanic.getLastLongitude());
            resolvedEta = distKm != null ? Math.max(10, (int) Math.round(distKm * 3.0 + 10.0)) : 25;
        }

        sos.setAssignedMechanic(mechanic);
        sos.setAssignedAt(LocalDateTime.now());
        sos.setAcceptedAt(null);
        sos.setEtaMinutes(resolvedEta);
        sos.setStatus(SosStatus.ASSIGNED);
        SosRequest saved = sosRequestRepository.save(sos);

        String historyNote = "Assigned to mechanic " + mechanic.getName() + " (ETA ~" + resolvedEta + " mins).";
        if (adminOverride && !effectivelyAvailable) {
            historyNote += " [ADMIN OVERRIDE: mechanic was marked unavailable]";
        }
        logHistory(saved, SosStatus.ASSIGNED.name(), adminUser, historyNote);

        saveNotification(mechanic,
                "URGENT SOS #" + saved.getId() + " (" + saved.getSosService().getName() + ") assigned to you! Accept within "
                        + getUnacceptedTimeoutMinutes() + " minutes.");
        notifyCustomer(saved,
                "Mechanic " + mechanic.getName() + " assigned to your SOS #" + saved.getId() + " (ETA ~" + resolvedEta + " mins).");

        return toRequestDto(saved, "ADMIN");
    }

    @Transactional
    public SosDtos.ConvertToServiceResponse convertToNormalServiceRequest(Long sosId, CustomUserDetails actor) {
        SosRequest sos = getSosOrThrow(sosId);
        if (sos.getConvertedRequestId() != null) {
            throw new BadRequestException("This SOS request was already converted to SR-" + sos.getConvertedRequestId());
        }
        if (sos.getStatus() == SosStatus.CLOSED || sos.getStatus() == SosStatus.CANCELLED) {
            throw new InvalidTransitionException("Closed or cancelled SOS requests cannot be converted.");
        }

        User adminUser = userRepository.findById(actor.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Admin not found"));

        ServiceSlot slot = slotRepository.findAllByOrderByStartTimeAsc().stream().findFirst().orElse(null);
        LocalDate slotDate = LocalDate.now();
        boolean needsPickup = Boolean.TRUE.equals(sos.getNeedsTowing()) || Boolean.TRUE.equals(sos.getNeedsGarage());

        ServiceRequest sr = ServiceRequest.builder()
                .user(sos.getCustomer())
                .car(sos.getVehicle())
                .serviceType("Garage Follow-Up: " + sos.getSosService().getName())
                .requestDate(LocalDate.now())
                .bookingDate(slotDate)
                .bookingTime(slot != null ? slot.getLabel() : "09:00 AM - 11:00 AM")
                .slot(slot)
                .slotDate(slotDate)
                .status(ServiceStatus.REQUESTED.name())
                .estimateStatus(ServiceRequest.EstimateStatus.NONE)
                .cost(sos.getSosService().getBasePrice())
                .mechanic(sos.getAssignedMechanic())
                .assignedAt(sos.getAssignedMechanic() != null ? LocalDateTime.now() : null)
                .dropoffType(needsPickup ? "PICKUP_DELIVERY" : "SELF_DROPOFF")
                .pickupRequired(needsPickup)
                .pickupAddress(sos.getAddressText())
                .pickupAddressSnapshot(sos.getAddressText())
                .pickupContactName(sos.getCustomer().getName())
                .pickupContactPhone(sos.getContactPhone())
                .pickupLatitude(sos.getLatitude())
                .pickupLongitude(sos.getLongitude())
                .customerNotes("Converted from SOS #" + sos.getId() + (StringUtils.hasText(sos.getNotes()) ? " — " + sos.getNotes() : ""))
                .rescheduleCount(0)
                .build();
        if (sr.getMechanic() != null) {
            sr.setStatus(ServiceStatus.ASSIGNED.name());
        }

        ServiceRequest createdSr = serviceRepository.save(sr);

        sos.setConvertedRequestId(createdSr.getId());
        sos.setNeedsGarage(true);
        sos.setStatus(SosStatus.CLOSED);
        sosRequestRepository.save(sos);

        logHistory(sos, SosStatus.CLOSED.name(), adminUser,
                "Converted to standard garage Service Request SR-" + createdSr.getId() + " for workshop repair.");

        notifyCustomer(sos,
                "Your SOS #" + sos.getId() + " has been converted to garage service request SR-" + createdSr.getId() + ".");

        return SosDtos.ConvertToServiceResponse.builder()
                .sosRequest(toRequestDto(sos, "ADMIN"))
                .convertedServiceRequestId(createdSr.getId())
                .message("Converted SOS #" + sos.getId() + " to normal Service Request SR-" + createdSr.getId())
                .build();
    }

    @Scheduled(fixedDelay = 30000)
    @Transactional
    public void autoReturnExpiredAssignments() {
        LocalDateTime cutoff = LocalDateTime.now().minusMinutes(getUnacceptedTimeoutMinutes());
        List<SosRequest> expired = sosRequestRepository.findExpiredAssignedRequests(cutoff);
        for (SosRequest sos : expired) {
            User prevMech = sos.getAssignedMechanic();
            sos.setAssignedMechanic(null);
            sos.setAssignedAt(null);
            sos.setAcceptedAt(null);
            sos.setStatus(SosStatus.SOS_REQUESTED);
            sosRequestRepository.save(sos);

            String prevName = prevMech != null ? prevMech.getName() : "Mechanic";
            logHistory(sos, SosStatus.SOS_REQUESTED.name(), null,
                    "Auto-returned to admin queue: " + prevName + " did not accept within " + getUnacceptedTimeoutMinutes() + " mins.");
            notifyAdmins("ALERT: SOS #" + sos.getId() + " returned to queue (" + prevName + " missed the "
                    + getUnacceptedTimeoutMinutes() + "-min acceptance window).");
        }
    }

    // ------------------------------------------------------------------
    // Mechanic Operations
    // ------------------------------------------------------------------

    @Transactional(readOnly = true)
    public List<SosDtos.SosRequestDto> getMechanicRequests(CustomUserDetails currentUser) {
        return sosRequestRepository.findByAssignedMechanicIdOrderByCreatedAtAsc(currentUser.getId()).stream()
                .map(r -> toRequestDto(r, "MECHANIC"))
                .toList();
    }

    @Transactional(readOnly = true)
    public SosDtos.SosRequestDto getMechanicRequestById(Long id, CustomUserDetails currentUser) {
        SosRequest sos = getSosOrThrow(id);
        assertAssignedMechanic(sos, currentUser.getId());
        return toRequestDto(sos, "MECHANIC");
    }

    @Transactional
    public SosDtos.SosRequestDto acceptMechanicJob(Long id, SosDtos.AcceptRequest req, CustomUserDetails currentUser) {
        SosRequest sos = getSosOrThrow(id);
        assertAssignedMechanic(sos, currentUser.getId());
        if (sos.getStatus() != SosStatus.ASSIGNED) {
            throw new InvalidTransitionException("SOS job can only be accepted from ASSIGNED status. Current: " + sos.getStatus());
        }

        User mechanic = sos.getAssignedMechanic();
        if (req != null && req.getLatitude() != null && req.getLongitude() != null) {
            updateMechanicLocationFields(mechanic, req.getLatitude(), req.getLongitude());
        }
        if (req != null && req.getEtaMinutes() != null && req.getEtaMinutes() > 0) {
            sos.setEtaMinutes(req.getEtaMinutes());
        }
        sos.setStatus(SosStatus.ACCEPTED);
        sos.setAcceptedAt(LocalDateTime.now());
        SosRequest saved = sosRequestRepository.save(sos);

        logHistory(saved, SosStatus.ACCEPTED.name(), mechanic,
                "Mechanic " + mechanic.getName() + " accepted SOS job (ETA ~" + (saved.getEtaMinutes() != null ? saved.getEtaMinutes() : 25) + " mins).");

        notifyCustomer(saved,
                "Mechanic " + mechanic.getName() + " accepted your SOS #" + saved.getId() + " and is preparing for dispatch.");
        notifyAdmins("Mechanic " + mechanic.getName() + " accepted SOS #" + saved.getId() + ".");
        return toRequestDto(saved, "MECHANIC");
    }

    @Transactional
    public SosDtos.SosRequestDto declineMechanicJob(Long id, String reason, CustomUserDetails currentUser) {
        if (!StringUtils.hasText(reason)) {
            throw new BadRequestException("A decline reason is required.");
        }
        SosRequest sos = getSosOrThrow(id);
        assertAssignedMechanic(sos, currentUser.getId());
        if (sos.getStatus() != SosStatus.ASSIGNED && sos.getStatus() != SosStatus.ACCEPTED) {
            throw new InvalidTransitionException("Cannot decline SOS after status reaches " + sos.getStatus());
        }

        User mechanic = sos.getAssignedMechanic();
        sos.setAssignedMechanic(null);
        sos.setAssignedAt(null);
        sos.setAcceptedAt(null);
        sos.setStatus(SosStatus.SOS_REQUESTED);
        SosRequest saved = sosRequestRepository.save(sos);

        logHistory(saved, SosStatus.SOS_REQUESTED.name(), mechanic,
                "Declined by " + mechanic.getName() + ": " + reason.trim());
        notifyAdmins("SOS #" + saved.getId() + " declined by " + mechanic.getName() + " (" + reason.trim() + "). Returned for reassignment.");
        return toRequestDto(saved, "ADMIN");
    }

    @Transactional
    public SosDtos.SosRequestDto updateMechanicStatus(Long id, SosDtos.StatusUpdateRequest req, CustomUserDetails currentUser) {
        SosRequest sos = getSosOrThrow(id);
        assertAssignedMechanic(sos, currentUser.getId());
        User mechanic = sos.getAssignedMechanic();

        if (req != null && req.getLatitude() != null && req.getLongitude() != null) {
            updateMechanicLocationFields(mechanic, req.getLatitude(), req.getLongitude());
        }

        boolean flagUpdated = false;
        if (req != null && req.getNeedsTowing() != null && !req.getNeedsTowing().equals(sos.getNeedsTowing())) {
            sos.setNeedsTowing(req.getNeedsTowing());
            flagUpdated = true;
            logHistory(sos, sos.getStatus().name(), mechanic,
                    Boolean.TRUE.equals(req.getNeedsTowing()) ? "Flagged: NEEDS_TOWING" : "Cleared NEEDS_TOWING flag");
        }
        if (req != null && req.getNeedsGarage() != null && !req.getNeedsGarage().equals(sos.getNeedsGarage())) {
            sos.setNeedsGarage(req.getNeedsGarage());
            flagUpdated = true;
            logHistory(sos, sos.getStatus().name(), mechanic,
                    Boolean.TRUE.equals(req.getNeedsGarage()) ? "Flagged: NEEDS_GARAGE" : "Cleared NEEDS_GARAGE flag");
        }

        if (req != null && StringUtils.hasText(req.getStatus())) {
            SosStatus next;
            try {
                next = SosStatus.valueOf(req.getStatus().trim().toUpperCase(Locale.ENGLISH));
            } catch (IllegalArgumentException ex) {
                throw new BadRequestException("Invalid SOS status: " + req.getStatus());
            }

            if (next != sos.getStatus()) {
                validateMechanicStepTransition(sos.getStatus(), next);
                sos.setStatus(next);
                if (next == SosStatus.ARRIVED) {
                    sos.setArrivedAt(LocalDateTime.now());
                } else if (next == SosStatus.COMPLETED) {
                    sos.setCompletedAt(LocalDateTime.now());
                    sosPaymentService.lockSosBill(sos);
                }
                sosRequestRepository.save(sos);

                String historyNote = StringUtils.hasText(req.getNote())
                        ? req.getNote().trim()
                        : ("Status updated to " + next.name() + " by " + mechanic.getName());
                logHistory(sos, next.name(), mechanic, historyNote);

                String customerMsg = switch (next) {
                    case ON_THE_WAY -> "Mechanic " + mechanic.getName() + " is on the way for SOS #" + sos.getId() + "!";
                    case ARRIVED -> "Mechanic " + mechanic.getName() + " has arrived at your SOS location (#" + sos.getId() + ").";
                    case COMPLETED -> "SOS #" + sos.getId() + " service completed! Total ₹"
                            + Math.round(sos.getFinalAmount() != null ? sos.getFinalAmount() : 0) + ". Wait for payment request.";
                    default -> "SOS #" + sos.getId() + " status updated to " + next.name();
                };
                notifyCustomer(sos, customerMsg);
                return toRequestDto(sos, "MECHANIC");
            }
        }

        if (flagUpdated) {
            sosRequestRepository.save(sos);
            if (Boolean.TRUE.equals(sos.getNeedsTowing()) || Boolean.TRUE.equals(sos.getNeedsGarage())) {
                notifyAdmins("SOS #" + sos.getId() + " flagged by " + mechanic.getName() + ":"
                        + (Boolean.TRUE.equals(sos.getNeedsTowing()) ? " NEEDS_TOWING" : "")
                        + (Boolean.TRUE.equals(sos.getNeedsGarage()) ? " NEEDS_GARAGE" : ""));
            }
        }
        return toRequestDto(sosRequestRepository.save(sos), "MECHANIC");
    }

    @Transactional
    public SosDtos.SosRequestDto addExtraWork(Long id, SosDtos.ExtraWorkRequest req, CustomUserDetails currentUser) {
        if (req == null || !StringUtils.hasText(req.getDescription()) || req.getCost() == null || req.getCost() <= 0) {
            throw new BadRequestException("Extra work description and a positive cost are required.");
        }
        SosRequest sos = getSosOrThrow(id);
        assertAssignedMechanic(sos, currentUser.getId());
        if (sos.getStatus() != SosStatus.ACCEPTED
                && sos.getStatus() != SosStatus.ON_THE_WAY
                && sos.getStatus() != SosStatus.ARRIVED) {
            throw new InvalidTransitionException("Extra work can only be added while the SOS job is active (ACCEPTED/ON_THE_WAY/ARRIVED).");
        }

        sos.setExtraWorkDescription(req.getDescription().trim());
        sos.setExtraWorkCost(Math.round(req.getCost() * 100.0) / 100.0);
        sos.setExtraWorkApproved(false);
        sosRequestRepository.save(sos);

        logHistory(sos, sos.getStatus().name(), sos.getAssignedMechanic(),
                String.format("Extra work proposed (+₹%.0f): %s", sos.getExtraWorkCost(), sos.getExtraWorkDescription()));
        notifyCustomer(sos,
                String.format("Mechanic proposed extra work (+₹%.0f) on SOS #%d: %s. Please approve or decline in Carlofy.",
                        sos.getExtraWorkCost(), sos.getId(), sos.getExtraWorkDescription()));
        return toRequestDto(sos, "MECHANIC");
    }

    @Transactional
    public SosDtos.SosRequestDto uploadAdditionalMedia(Long id, MultipartFile file, CustomUserDetails currentUser) {
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("Please select an image or video file.");
        }
        SosRequest sos = getSosOrThrow(id);
        if ("MECHANIC".equals(currentUser.getRole())) {
            assertAssignedMechanic(sos, currentUser.getId());
        } else if ("CUSTOMER".equals(currentUser.getRole())) {
            if (!sos.getCustomer().getId().equals(currentUser.getId())) {
                throw new ForbiddenException("You do not own this SOS request.");
            }
        } else {
            throw new ForbiddenException("Unauthorized role.");
        }

        User uploader = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        saveUploadedMedia(sos, file, uploader);
        return toRequestDto(sos, currentUser.getRole());
    }

    @Transactional
    public Map<String, Object> updateMechanicAvailabilityAndLocation(
            SosDtos.MechanicLocationAvailabilityRequest req, CustomUserDetails currentUser) {
        User mechanic = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Mechanic not found"));
        if (req.getAvailability() != null) {
            mechanic.setAvailability(req.getAvailability());
            mechanic.setIsAvailable(req.getAvailability());
        }
        if (req.getLatitude() != null && req.getLongitude() != null) {
            mechanic.setLastLatitude(req.getLatitude());
            mechanic.setLastLongitude(req.getLongitude());
            mechanic.setLastSeenAt(LocalDateTime.now());
        }
        userRepository.save(mechanic);
        return Map.of(
                "availability", Boolean.TRUE.equals(mechanic.getAvailability()),
                "lastLatitude", mechanic.getLastLatitude() != null ? mechanic.getLastLatitude() : 0.0,
                "lastLongitude", mechanic.getLastLongitude() != null ? mechanic.getLastLongitude() : 0.0,
                "lastSeenAt", mechanic.getLastSeenAt() != null ? mechanic.getLastSeenAt().toString() : ""
        );
    }

    public Path resolveMediaPath(String filename) {
        if (!StringUtils.hasText(filename) || filename.contains("..") || filename.contains("/") || filename.contains("\\")) {
            throw new BadRequestException("Invalid media filename.");
        }
        return SOS_MEDIA_DIR.resolve(filename).normalize();
    }

    public String getSignedMediaUrlIfRemote(String filename) {
        if (!StringUtils.hasText(filename) || filename.contains("..") || filename.contains("/") || filename.contains("\\")) {
            throw new BadRequestException("Invalid media filename.");
        }
        if (supabaseStorageService != null && supabaseStorageService.isConfigured()) {
            return supabaseStorageService.createSignedUrl("sos/" + filename);
        }
        return null;
    }

    // ------------------------------------------------------------------
    // Internal Helpers
    // ------------------------------------------------------------------

    private void validateMechanicStepTransition(SosStatus current, SosStatus next) {
        boolean valid = (current == SosStatus.ACCEPTED && next == SosStatus.ON_THE_WAY)
                || (current == SosStatus.ON_THE_WAY && next == SosStatus.ARRIVED)
                || (current == SosStatus.ARRIVED && next == SosStatus.COMPLETED);
        if (!valid) {
            throw new InvalidTransitionException("Invalid SOS transition from " + current + " to " + next);
        }
    }

    private void validateServiceSave(SosDtos.SosServiceSaveRequest req) {
        if (req == null || !StringUtils.hasText(req.getName())) {
            throw new BadRequestException("SOS service name is required.");
        }
    }

    private void updateMechanicLocationFields(User mechanic, Double lat, Double lng) {
        mechanic.setLastLatitude(lat);
        mechanic.setLastLongitude(lng);
        mechanic.setLastSeenAt(LocalDateTime.now());
        userRepository.save(mechanic);
    }

    private void saveUploadedMedia(SosRequest sos, MultipartFile file, User uploader) {
        try {
            String original = file.getOriginalFilename() != null ? file.getOriginalFilename() : "upload.jpg";
            String ext = "";
            int dot = original.lastIndexOf('.');
            if (dot >= 0 && dot < original.length() - 1) {
                ext = original.substring(dot).replaceAll("[^a-zA-Z0-9.]", "");
            }
            String generatedName = UUID.randomUUID() + ext;
            if (supabaseStorageService != null && supabaseStorageService.isConfigured()) {
                supabaseStorageService.uploadPrivate("sos/" + generatedName, file.getBytes(), file.getContentType());
            } else {
                Files.createDirectories(SOS_MEDIA_DIR);
                Path target = SOS_MEDIA_DIR.resolve(generatedName);
                Files.write(target, file.getBytes());
            }

            String contentType = file.getContentType() != null ? file.getContentType().toLowerCase(Locale.ENGLISH) : "";
            String mediaType = contentType.startsWith("video/") ? "VIDEO" : "IMAGE";

            mediaRepository.save(SosRequestMedia.builder()
                    .sosRequest(sos)
                    .fileUrl("/api/sos/media/" + generatedName)
                    .type(mediaType)
                    .uploadedBy(uploader)
                    .createdAt(LocalDateTime.now())
                    .build());
        } catch (IOException ex) {
            throw new BadRequestException("Failed to store uploaded media file: " + ex.getMessage());
        }
    }

    /**
     * Returns ALL mechanics (not just available ones) so the modal can show
     * greyed-out entries for unavailable / pending / suspended mechanics.
     * NULL availability is treated as available (true).
     * Each entry includes the mechanic's current open SOS job count.
     */
    private List<SosDtos.AssignMechanicOptionDto> getAvailableMechanicsSorted(Double targetLat, Double targetLng) {
        List<User> allMechanics = userRepository.findByRole(User.Role.MECHANIC);
        return allMechanics.stream()
                .filter(m -> m.getStatus() == null || m.getStatus() == User.UserStatus.ACTIVE
                        || m.getStatus() == User.UserStatus.PENDING)
                .map(m -> {
                    // NULL availability treated as available
                    boolean effectivelyAvailable = !Boolean.FALSE.equals(m.getAvailability());
                    boolean isApproved = m.getApprovalStatus() == User.ApprovalStatus.APPROVED;
                    boolean selectable = effectivelyAvailable && isApproved
                            && (m.getStatus() == null || m.getStatus() == User.UserStatus.ACTIVE);

                    // Build a human-readable reason label for non-selectable entries
                    String reasonLabel = null;
                    if (!isApproved) {
                        reasonLabel = m.getApprovalStatus() != null ? m.getApprovalStatus().name() : "NOT APPROVED";
                    } else if (!effectivelyAvailable) {
                        reasonLabel = "UNAVAILABLE";
                    } else if (m.getStatus() == User.UserStatus.PENDING) {
                        reasonLabel = "PENDING ACTIVATION";
                    }

                    Double distKm = computeDistanceKm(targetLat, targetLng, m.getLastLatitude(), m.getLastLongitude());
                    Integer eta = distKm != null ? Math.max(10, (int) Math.round(distKm * 3.0 + 10.0)) : null;

                    // Count open (non-terminal) SOS jobs for this mechanic
                    long openJobs = sosRequestRepository.findByAssignedMechanicIdOrderByCreatedAtAsc(m.getId())
                            .stream()
                            .filter(r -> !TERMINAL_STATUSES.contains(r.getStatus()))
                            .count();

                    return SosDtos.AssignMechanicOptionDto.builder()
                            .id(m.getId())
                            .name(m.getName())
                            .phone(m.getPhone())
                            .specialization(m.getSpecialization())
                            .experienceYears(m.getExperienceYears())
                            .availability(effectivelyAvailable)
                            .approvalStatus(m.getApprovalStatus() != null ? m.getApprovalStatus().name() : null)
                            .selectable(selectable)
                            .reasonLabel(reasonLabel)
                            .openJobCount((int) openJobs)
                            .lastLatitude(m.getLastLatitude())
                            .lastLongitude(m.getLastLongitude())
                            .lastSeenAt(m.getLastSeenAt())
                            .distanceKm(distKm)
                            .estimatedEtaMinutes(eta)
                            .build();
                })
                // Sort: selectable first, then by distance, then by name
                .sorted(Comparator
                        .comparing((SosDtos.AssignMechanicOptionDto m) -> Boolean.TRUE.equals(m.getSelectable()) ? 0 : 1)
                        .thenComparing(m -> m.getDistanceKm() == null ? 1 : 0)
                        .thenComparing(m -> m.getDistanceKm() != null ? m.getDistanceKm() : Double.MAX_VALUE)
                        .thenComparing(SosDtos.AssignMechanicOptionDto::getName, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    private Double computeDistanceKm(Double lat1, Double lon1, Double lat2, Double lon2) {
        if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return null;
        double r = 6371.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return Math.round(r * c * 10.0) / 10.0;
    }

    private SosRequest getSosOrThrow(Long id) {
        return sosRequestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("SOS request not found: " + id));
    }

    private void assertAssignedMechanic(SosRequest sos, Long mechanicId) {
        if (sos.getAssignedMechanic() == null || !sos.getAssignedMechanic().getId().equals(mechanicId)) {
            throw new ForbiddenException("You are not the assigned mechanic for this SOS request.");
        }
    }

    private void logHistory(SosRequest sos, String status, User changedBy, String note) {
        historyRepository.save(SosStatusHistory.builder()
                .sosRequest(sos)
                .status(status)
                .changedBy(changedBy)
                .changedAt(LocalDateTime.now())
                .note(note)
                .build());
    }

    private void saveNotification(User user, String msg) {
        if (user == null) return;
        notificationRepository.save(Notification.builder()
                .user(user)
                .message(msg)
                .createdAt(LocalDateTime.now())
                .isRead(false)
                .build());
    }

    private void notifyAdmins(String msg) {
        List<User> admins = userRepository.findByRole(User.Role.ADMIN);
        if (admins != null) {
            for (User admin : admins) {
                saveNotification(admin, msg);
            }
        }
    }

    private void notifyCustomer(SosRequest sos, String msg) {
        User customer = sos.getCustomer();
        if (customer == null) return;
        saveNotification(customer, msg);

        if (smsEnabled && StringUtils.hasText(sos.getContactPhone())) {
            System.out.printf("[SMS SOS] To %s: %s%n", sos.getContactPhone(), msg);
        }
        if (mailSender != null && StringUtils.hasText(mailUsername) && StringUtils.hasText(customer.getEmail())) {
            try {
                MimeMessage mime = mailSender.createMimeMessage();
                MimeMessageHelper helper = new MimeMessageHelper(mime, true, "UTF-8");
                helper.setFrom(mailUsername, "Carlofy SOS");
                helper.setTo(customer.getEmail());
                helper.setSubject("Carlofy SOS Update • #" + sos.getId() + " (" + sos.getStatus().name() + ")");
                helper.setText(
                        "<div style='font-family:sans-serif;max-width:480px;margin:auto;padding:24px;background:#08090c;color:#fff;border:1px solid #ef444444;border-radius:16px;'>"
                                + "<h2 style='color:#d9ff3f;font-style:italic;margin:0 0 10px;'>SOS #" + sos.getId() + " • " + sos.getStatus().name() + "</h2>"
                                + "<p style='color:#e2e8f0;font-size:14px;line-height:1.6;'>" + escapeHtml(msg) + "</p>"
                                + "</div>",
                        true
                );
                mailSender.send(mime);
            } catch (Exception ex) {
                System.err.println("[EMAIL SOS WARNING] Failed to notify customer " + customer.getEmail() + ": " + ex.getMessage());
            }
        }
    }

    private String escapeHtml(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }

    private SosDtos.SosServiceDto toServiceDto(SosServiceEntity s) {
        return SosDtos.SosServiceDto.builder()
                .id(s.getId())
                .name(s.getName())
                .iconUrl(s.getIconUrl())
                .description(s.getDescription())
                .basePrice(s.getBasePrice())
                .durationText(s.getDurationText())
                .inclusions(s.getInclusions())
                .availableFrom(s.getAvailableFrom())
                .availableTo(s.getAvailableTo())
                .active(s.getActive())
                .currentlyWithinHours(isWithinHours(s.getAvailableFrom(), s.getAvailableTo()))
                .build();
    }

    private boolean isWithinHours(String fromStr, String toStr) {
        try {
            if (!StringUtils.hasText(fromStr) || !StringUtils.hasText(toStr)) return true;
            LocalTime from = LocalTime.parse(fromStr.trim());
            LocalTime to = LocalTime.parse(toStr.trim());
            LocalTime now = LocalTime.now();
            if (from.equals(LocalTime.MIN) && to.equals(LocalTime.of(23, 59))) return true;
            if (!to.isBefore(from)) {
                return !now.isBefore(from) && !now.isAfter(to);
            }
            return !now.isBefore(from) || !now.isAfter(to);
        } catch (Exception ignored) {
            return true;
        }
    }

    public SosDtos.SosRequestDto toRequestDto(SosRequest sos, String viewerRole) {
        LocalDateTime now = LocalDateTime.now();
        long minutesWaiting = sos.getCreatedAt() != null ? Duration.between(sos.getCreatedAt(), now).toMinutes() : 0L;
        boolean unassignedOverdue = sos.getStatus() == SosStatus.SOS_REQUESTED
                && minutesWaiting >= getUnassignedAlertMinutes();
        boolean unacceptedOverdue = sos.getStatus() == SosStatus.ASSIGNED
                && sos.getAssignedAt() != null
                && Duration.between(sos.getAssignedAt(), now).toMinutes() >= getUnacceptedTimeoutMinutes();

        boolean mechanicRestrictedPrivacy = "MECHANIC".equals(viewerRole)
                && (sos.getStatus() == SosStatus.CLOSED || sos.getStatus() == SosStatus.CANCELLED);

        List<SosDtos.SosMediaDto> mediaDtos = mediaRepository.findBySosRequestIdOrderByCreatedAtAsc(sos.getId()).stream()
                .map(m -> SosDtos.SosMediaDto.builder()
                        .id(m.getId())
                        .fileUrl(m.getFileUrl())
                        .type(m.getType())
                        .uploadedByName(m.getUploadedBy() != null ? m.getUploadedBy().getName() : null)
                        .uploadedByRole(m.getUploadedBy() != null && m.getUploadedBy().getRole() != null
                                ? m.getUploadedBy().getRole().name() : null)
                        .createdAt(m.getCreatedAt())
                        .build())
                .toList();

        List<SosDtos.SosHistoryDto> historyDtos = historyRepository.findBySosRequestIdOrderByChangedAtAsc(sos.getId()).stream()
                .map(h -> SosDtos.SosHistoryDto.builder()
                        .id(h.getId())
                        .status(h.getStatus())
                        .changedByName(h.getChangedBy() != null ? h.getChangedBy().getName() : "System")
                        .changedByRole(h.getChangedBy() != null && h.getChangedBy().getRole() != null
                                ? h.getChangedBy().getRole().name() : "SYSTEM")
                        .changedAt(h.getChangedAt())
                        .note(h.getNote())
                        .build())
                .toList();

        return SosDtos.SosRequestDto.builder()
                .id(sos.getId())
                .customerId(sos.getCustomer().getId())
                .customerName(sos.getCustomer().getName())
                .customerEmail(mechanicRestrictedPrivacy ? null : sos.getCustomer().getEmail())
                .customerPhone(mechanicRestrictedPrivacy ? null : sos.getCustomer().getPhone())
                .vehicleId(sos.getVehicle().getId())
                .vehicleBrand(sos.getVehicle().getBrand())
                .vehicleModel(sos.getVehicle().getModel())
                .vehicleNumber(sos.getVehicle().getNumber())
                .sosServiceId(sos.getSosService().getId())
                .sosServiceName(sos.getSosService().getName())
                .sosServiceIcon(sos.getSosService().getIconUrl())
                .basePrice(sos.getSosService().getBasePrice())
                .durationText(sos.getSosService().getDurationText())
                .latitude(mechanicRestrictedPrivacy ? null : sos.getLatitude())
                .longitude(mechanicRestrictedPrivacy ? null : sos.getLongitude())
                .addressText(mechanicRestrictedPrivacy ? "Hidden after SOS completion/closure" : sos.getAddressText())
                .contactPhone(mechanicRestrictedPrivacy ? null : sos.getContactPhone())
                .callbackPreference(sos.getCallbackPreference())
                .notes(sos.getNotes())
                .extraWorkDescription(sos.getExtraWorkDescription())
                .extraWorkCost(sos.getExtraWorkCost())
                .extraWorkApproved(sos.getExtraWorkApproved())
                .needsTowing(sos.getNeedsTowing())
                .needsGarage(sos.getNeedsGarage())
                .status(sos.getStatus().name())
                .paymentStatus(sos.getPaymentStatus())
                .paymentSummary(sosPaymentService.getSummaryForSos(sos))
                .etaMinutes(sos.getEtaMinutes())
                .assignedMechanicId(sos.getAssignedMechanic() != null ? sos.getAssignedMechanic().getId() : null)
                .assignedMechanicName(sos.getAssignedMechanic() != null ? sos.getAssignedMechanic().getName() : null)
                .assignedMechanicPhone(sos.getAssignedMechanic() != null ? sos.getAssignedMechanic().getPhone() : null)
                .mechanicLatitude(sos.getAssignedMechanic() != null ? sos.getAssignedMechanic().getLastLatitude() : null)
                .mechanicLongitude(sos.getAssignedMechanic() != null ? sos.getAssignedMechanic().getLastLongitude() : null)
                .mechanicLastSeenAt(sos.getAssignedMechanic() != null ? sos.getAssignedMechanic().getLastSeenAt() : null)
                .assignedAt(sos.getAssignedAt())
                .acceptedAt(sos.getAcceptedAt())
                .arrivedAt(sos.getArrivedAt())
                .completedAt(sos.getCompletedAt())
                .finalAmount(sos.getFinalAmount())
                .convertedRequestId(sos.getConvertedRequestId())
                .createdAt(sos.getCreatedAt())
                .canCancel(sos.getStatus() == SosStatus.SOS_REQUESTED
                        || sos.getStatus() == SosStatus.ASSIGNED
                        || sos.getStatus() == SosStatus.ACCEPTED)
                .unassignedOverdue(unassignedOverdue)
                .unacceptedOverdue(unacceptedOverdue)
                .minutesWaiting(minutesWaiting)
                .media(mediaDtos)
                .history(historyDtos)
                .build();
    }
}
