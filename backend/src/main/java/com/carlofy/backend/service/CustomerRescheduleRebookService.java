package com.carlofy.backend.service;

import com.carlofy.backend.dto.RescheduleDtos;
import com.carlofy.backend.dto.ServicePackageViewDto;
import com.carlofy.backend.dto.SlotDtos;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ForbiddenException;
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
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
@RequiredArgsConstructor
public class CustomerRescheduleRebookService {

    private static final Set<String> RESCHEDULABLE_STATUSES = Set.of(
            ServiceStatus.REQUESTED.name(),
            ServiceStatus.ASSIGNED.name(),
            ServiceStatus.PICKUP_SCHEDULED.name()
    );

    private static final Set<String> REBOOKABLE_STATUSES = Set.of(
            ServiceStatus.COMPLETED.name(),
            ServiceStatus.CLOSED.name(),
            "CANCELLED"
    );

    private final ServiceRepository serviceRepository;
    private final RescheduleHistoryRepository rescheduleHistoryRepository;
    private final AddressRepository addressRepository;
    private final ServiceSlotRepository slotRepository;
    private final SlotService slotService;
    private final PickupOtpRepository pickupOtpRepository;
    private final PickupOtpService pickupOtpService;
    private final PaymentService paymentService;
    private final LogisticsRepository logisticsRepository;
    private final ServiceCatalogService catalogService;
    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;
    private final JobUpdateRepository jobUpdateRepository;

    @Autowired(required = false)
    private JavaMailSender mailSender;

    @Value("${app.reschedule.min-hours-before-slot:2}")
    private int minHoursBeforeSlot = 2;

    @Value("${app.reschedule.max-count:2}")
    private int maxReschedules = 2;

    @Value("${spring.mail.username:}")
    private String mailUsername = "";

    @Value("${app.sms.enabled:false}")
    private boolean smsEnabled = false;

    public int getMinHoursBeforeSlot() {
        return Math.max(0, minHoursBeforeSlot);
    }

    public int getMaxReschedules() {
        return Math.max(1, maxReschedules);
    }

    @Transactional(readOnly = true)
    public RescheduleDtos.RescheduleOptionsDto getRescheduleOptions(
            Long requestId, LocalDate requestedDate, CustomUserDetails currentUser) {
        ServiceRequest sr = getOwnedRequestOrThrow(requestId, currentUser);
        EligibilityResult eligibility = checkEligibility(sr, LocalDateTime.now());

        SlotDtos.SlotBookingConfigDto bookingConfig = slotService.getBookingConfig();
        LocalDate effectiveDate = resolveTargetDate(requestedDate, sr, bookingConfig);
        List<SlotDtos.SlotAvailabilityDto> slots = slotService.getSlotsForDate(effectiveDate);
        List<RescheduleDtos.RescheduleHistoryDto> history = getHistoryForRequest(requestId);

        LocalDate currentSlotDate = sr.getSlotDate() != null ? sr.getSlotDate() : sr.getBookingDate();
        return RescheduleDtos.RescheduleOptionsDto.builder()
                .requestId(sr.getId())
                .currentStatus(sr.getStatus())
                .currentSlotDate(currentSlotDate)
                .currentSlotId(sr.getSlot() != null ? sr.getSlot().getId() : null)
                .currentSlotLabel(sr.getSlot() != null ? sr.getSlot().getLabel() : sr.getBookingTime())
                .pickupRequired(Boolean.TRUE.equals(sr.getPickupRequired()))
                .currentPickupAddressId(sr.getPickupAddressId())
                .currentPickupAddressSnapshot(sr.getPickupAddressSnapshot())
                .currentDeliveryAddressId(sr.getDeliveryAddressId())
                .currentDeliveryAddressSnapshot(sr.getDeliveryAddressSnapshot())
                .allowed(eligibility.allowed())
                .blockedReason(eligibility.reason())
                .rescheduleCount(sr.getRescheduleCount() != null ? sr.getRescheduleCount() : 0)
                .maxReschedules(getMaxReschedules())
                .minHoursBeforeSlot(getMinHoursBeforeSlot())
                .mechanicAssigned(sr.getMechanic() != null)
                .assignedMechanicName(sr.getMechanic() != null ? sr.getMechanic().getName() : null)
                .bookingConfig(bookingConfig)
                .selectedDate(effectiveDate)
                .slots(slots)
                .history(history)
                .build();
    }

    @Transactional
    public RescheduleDtos.RescheduleResponseDto rescheduleRequest(
            Long requestId, RescheduleDtos.RescheduleRequestDto payload, CustomUserDetails currentUser) {
        if (payload == null || !StringUtils.hasText(payload.getSlotDate()) || payload.getSlotId() == null) {
            throw new BadRequestException("New slot date and time slot are required.");
        }

        ServiceRequest sr = getOwnedRequestOrThrow(requestId, currentUser);
        EligibilityResult eligibility = checkEligibility(sr, LocalDateTime.now());
        if (!eligibility.allowed()) {
            throw new BadRequestException(eligibility.reason());
        }

        LocalDate newDate;
        try {
            newDate = LocalDate.parse(payload.getSlotDate().trim());
        } catch (Exception ex) {
            throw new BadRequestException("Invalid slot date format. Expected YYYY-MM-DD.");
        }

        ServiceSlot oldSlot = sr.getSlot();
        LocalDate oldDate = sr.getSlotDate() != null ? sr.getSlotDate() : sr.getBookingDate();
        Long oldSlotId = oldSlot != null ? oldSlot.getId() : null;
        String oldSlotLabel = oldSlot != null ? oldSlot.getLabel() : sr.getBookingTime();
        Long oldPickupAddressId = sr.getPickupAddressId();
        Long oldDeliveryAddressId = sr.getDeliveryAddressId();
        String oldPickupSnapshot = sr.getPickupAddressSnapshot();

        // Preserve current slot credit ONLY when staying on the same date; moving to a new date frees old spot automatically
        Long sameSlotIdIfSameDate = (oldDate != null && oldDate.equals(newDate)) ? oldSlotId : null;
        ServiceSlot newSlot = slotService.reserveAndValidateSlot(
                payload.getSlotId(), null, newDate, sameSlotIdIfSameDate);

        boolean pickupRequired = Boolean.TRUE.equals(sr.getPickupRequired());
        Long newPickupAddressId = oldPickupAddressId;
        Long newDeliveryAddressId = oldDeliveryAddressId;
        String newPickupSnapshot = oldPickupSnapshot;

        boolean scheduleChanged = !Objects.equals(oldDate, newDate) || !Objects.equals(oldSlotId, newSlot.getId());
        boolean addressChanged = false;

        if (pickupRequired) {
            if (payload.getPickupAddressId() != null && !Objects.equals(payload.getPickupAddressId(), oldPickupAddressId)) {
                Address pickupAddr = loadOwnedActiveAddress(payload.getPickupAddressId(), currentUser.getId(), "pickup");
                newPickupAddressId = pickupAddr.getId();
                newPickupSnapshot = pickupAddr.formatFullAddress();
                sr.setPickupAddressId(pickupAddr.getId());
                sr.setPickupAddressSnapshot(newPickupSnapshot);
                sr.setPickupAddress(newPickupSnapshot);
                sr.setPickupContactName(pickupAddr.getContactName());
                sr.setPickupContactPhone(pickupAddr.getContactPhone());
                sr.setPickupInstructions(pickupAddr.getInstructions());
                sr.setPickupLatitude(pickupAddr.getLatitude());
                sr.setPickupLongitude(pickupAddr.getLongitude());
                addressChanged = true;
            }
            if (payload.getDeliveryAddressId() != null && !Objects.equals(payload.getDeliveryAddressId(), oldDeliveryAddressId)) {
                Address deliveryAddr = loadOwnedActiveAddress(payload.getDeliveryAddressId(), currentUser.getId(), "delivery");
                newDeliveryAddressId = deliveryAddr.getId();
                String deliverySnap = deliveryAddr.formatFullAddress();
                sr.setDeliveryAddressId(deliveryAddr.getId());
                sr.setDeliveryAddressSnapshot(deliverySnap);
                sr.setDeliveryContactName(deliveryAddr.getContactName());
                sr.setDeliveryContactPhone(deliveryAddr.getContactPhone());
                sr.setDeliveryInstructions(deliveryAddr.getInstructions());
                sr.setDeliveryLatitude(deliveryAddr.getLatitude());
                sr.setDeliveryLongitude(deliveryAddr.getLongitude());
                addressChanged = true;
            }
        }

        if (!scheduleChanged && !addressChanged) {
            throw new BadRequestException("Please choose a different date, time slot, or pickup/delivery address to reschedule.");
        }

        sr.setSlot(newSlot);
        sr.setSlotDate(newDate);
        sr.setBookingDate(newDate);
        sr.setBookingTime(newSlot.getLabel());
        sr.setRescheduleCount((sr.getRescheduleCount() != null ? sr.getRescheduleCount() : 0) + 1);

        boolean mechanicReacceptanceRequired = false;
        if (sr.getMechanic() != null) {
            mechanicReacceptanceRequired = true;
            sr.setMechanicAcceptedAt(null);
            sr.setStatus(ServiceStatus.ASSIGNED.name());
            sr.setDeclineReason(null);
            sr.setCustomerUnavailableReason(null);
            if (pickupOtpService != null) {
                pickupOtpService.invalidateActiveOtps(
                        sr.getId(),
                        PickupOtp.OtpType.PICKUP,
                        currentUser.getId(),
                        "CUSTOMER",
                        "Invalidated due to customer reschedule to " + newDate + " (" + newSlot.getLabel() + ")"
                );
            }
        }

        ServiceRequest saved = serviceRepository.save(sr);

        // Keep logistics schedule & pickup address synced if present
        if (pickupRequired) {
            final LocalDateTime scheduledDt = LocalDateTime.of(
                    newDate,
                    newSlot.getStartTime() != null ? newSlot.getStartTime() : LocalTime.of(9, 0));
            final String updatedAddr = newPickupSnapshot;
            final Double lat = sr.getPickupLatitude();
            final Double lng = sr.getPickupLongitude();
            logisticsRepository.findByServiceRequestId(sr.getId()).ifPresent(lr -> {
                lr.setScheduledTime(scheduledDt);
                if (StringUtils.hasText(updatedAddr)) {
                    lr.setPickupAddress(updatedAddr);
                }
                if (lat != null) lr.setCurrentLat(lat);
                if (lng != null) lr.setCurrentLng(lng);
                logisticsRepository.save(lr);
            });
        }

        RescheduleHistory historyRow = rescheduleHistoryRepository.save(RescheduleHistory.builder()
                .serviceRequest(saved)
                .oldDate(oldDate)
                .oldSlot(oldSlot)
                .newDate(newDate)
                .newSlot(newSlot)
                .oldPickupAddressId(oldPickupAddressId)
                .newPickupAddressId(newPickupAddressId)
                .oldDeliveryAddressId(oldDeliveryAddressId)
                .newDeliveryAddressId(newDeliveryAddressId)
                .reason(StringUtils.hasText(payload.getReason()) ? payload.getReason().trim() : null)
                .rescheduledBy(saved.getUser())
                .rescheduledAt(LocalDateTime.now())
                .build());

        if (saved.getMechanic() != null) {
            jobUpdateRepository.save(JobUpdate.builder()
                    .serviceRequest(saved)
                    .mechanic(saved.getMechanic())
                    .statusAtUpdate(saved.getStatus())
                    .note("Customer rescheduled from " + oldDate + " (" + oldSlotLabel + ") to "
                            + newDate + " (" + newSlot.getLabel() + ")"
                            + (StringUtils.hasText(historyRow.getReason()) ? ". Reason: " + historyRow.getReason() : ""))
                    .createdAt(LocalDateTime.now())
                    .build());
        }

        notifyOnReschedule(saved, oldDate, oldSlotLabel, newDate, newSlot.getLabel(), mechanicReacceptanceRequired);

        if (pickupOtpService != null) pickupOtpService.attachOtpSummary(saved);
        if (paymentService != null) paymentService.attachPaymentSummary(saved);

        String responseMessage = mechanicReacceptanceRequired
                ? "Rescheduled to " + newDate + " (" + newSlot.getLabel() + "). Your mechanic has been notified to re-accept the new slot."
                : "Rescheduled to " + newDate + " (" + newSlot.getLabel() + ").";

        return RescheduleDtos.RescheduleResponseDto.builder()
                .serviceRequest(saved)
                .mechanicReacceptanceRequired(mechanicReacceptanceRequired)
                .message(responseMessage)
                .history(getHistoryForRequest(saved.getId()))
                .build();
    }

    @Transactional(readOnly = true)
    public RescheduleDtos.RebookDraftDto getRebookDraft(Long requestId, CustomUserDetails currentUser) {
        ServiceRequest orig = getOwnedRequestOrThrow(requestId, currentUser);
        if (!REBOOKABLE_STATUSES.contains(orig.getStatus())) {
            throw new BadRequestException("Only COMPLETED, CLOSED, or CANCELLED service requests can be rebooked.");
        }

        Car vehicle = orig.getCar();
        List<String> warnings = new ArrayList<>();
        List<RescheduleDtos.RebookPackageItemDto> itemDtos = new ArrayList<>();
        double estimatedTotal = 0.0;

        if (orig.getItems() != null) {
            for (ServiceRequestItem item : orig.getItems()) {
                ServicePackage pkg = item.getServicePackage();
                if (pkg == null) continue;
                int qty = item.getQuantity() != null && item.getQuantity() > 0 ? item.getQuantity() : 1;
                double oldPrice = item.getPriceAtBooking() != null ? item.getPriceAtBooking() : 0.0;

                if (!Boolean.TRUE.equals(pkg.getActive())) {
                    warnings.add("Package '" + pkg.getName() + "' is no longer available and was excluded. You can pick a replacement package.");
                    itemDtos.add(RescheduleDtos.RebookPackageItemDto.builder()
                            .packageId(pkg.getId())
                            .packageName(pkg.getName())
                            .categoryName(pkg.getCategoryName())
                            .quantity(qty)
                            .oldPriceAtBooking(oldPrice)
                            .currentPrice(0.0)
                            .priceDifference(0.0)
                            .available(false)
                            .priceChanged(false)
                            .unavailableReason("Package is currently inactive or discontinued.")
                            .currentPackage(null)
                            .build());
                    continue;
                }

                ServicePackageViewDto currentView = catalogService.toViewDto(pkg, vehicle);
                double currentPrice = currentView.getOfferPrice() != null ? currentView.getOfferPrice() : 0.0;
                double diff = Math.round((currentPrice - oldPrice) * 100.0) / 100.0;
                boolean priceChanged = Math.abs(diff) >= 0.01;
                if (priceChanged) {
                    String direction = diff > 0 ? ("increased by ₹" + Math.round(diff)) : ("decreased by ₹" + Math.round(-diff));
                    warnings.add("Current price for '" + pkg.getName() + "' has " + direction
                            + " (was ₹" + Math.round(oldPrice) + ", now ₹" + Math.round(currentPrice) + ").");
                }

                estimatedTotal += currentPrice * qty;
                itemDtos.add(RescheduleDtos.RebookPackageItemDto.builder()
                        .packageId(pkg.getId())
                        .packageName(pkg.getName())
                        .categoryName(pkg.getCategoryName())
                        .quantity(qty)
                        .oldPriceAtBooking(oldPrice)
                        .currentPrice(currentPrice)
                        .priceDifference(diff)
                        .available(true)
                        .priceChanged(priceChanged)
                        .unavailableReason(null)
                        .currentPackage(currentView)
                        .build());
            }
        }

        if (itemDtos.isEmpty() && StringUtils.hasText(orig.getServiceType())) {
            warnings.add("Original booking '" + orig.getServiceType() + "' has no linked service packages. Please select packages below.");
        }

        boolean pickupRequired = Boolean.TRUE.equals(orig.getPickupRequired())
                || "PICKUP_DELIVERY".equalsIgnoreCase(orig.getDropoffType());
        Long validPickupAddressId = null;
        boolean pickupAddressMissing = false;
        Long validDeliveryAddressId = null;
        boolean deliveryAddressMissing = false;

        if (pickupRequired) {
            if (orig.getPickupAddressId() != null) {
                Optional<Address> addr = addressRepository.findById(orig.getPickupAddressId())
                        .filter(a -> a.getUser() != null && a.getUser().getId().equals(currentUser.getId())
                                && !Boolean.TRUE.equals(a.getArchived()));
                if (addr.isPresent()) {
                    validPickupAddressId = addr.get().getId();
                } else {
                    pickupAddressMissing = true;
                    warnings.add("Previously saved pickup address was deleted or archived. Please choose another address.");
                }
            } else {
                pickupAddressMissing = true;
                warnings.add("No active saved pickup address found from the original booking. Please choose one.");
            }

            if (orig.getDeliveryAddressId() != null) {
                Optional<Address> addr = addressRepository.findById(orig.getDeliveryAddressId())
                        .filter(a -> a.getUser() != null && a.getUser().getId().equals(currentUser.getId())
                                && !Boolean.TRUE.equals(a.getArchived()));
                if (addr.isPresent()) {
                    validDeliveryAddressId = addr.get().getId();
                } else {
                    deliveryAddressMissing = true;
                    warnings.add("Previously saved delivery address was deleted or archived. Please choose another address.");
                }
            } else {
                validDeliveryAddressId = validPickupAddressId;
            }
        }

        String vehicleLabel = vehicle != null
                ? vehicle.getBrand() + " " + vehicle.getModel() + " (" + vehicle.getNumber() + ")"
                : "";

        return RescheduleDtos.RebookDraftDto.builder()
                .sourceRequestId(orig.getId())
                .sourceStatus(orig.getStatus())
                .vehicleId(vehicle != null ? vehicle.getId() : null)
                .vehicleLabel(vehicleLabel)
                .pickupRequired(pickupRequired)
                .dropoffType(pickupRequired ? "PICKUP_DELIVERY" : "SELF_DROPOFF")
                .pickupAddressId(validPickupAddressId)
                .pickupAddressMissing(pickupAddressMissing)
                .deliveryAddressId(validDeliveryAddressId)
                .deliveryAddressMissing(deliveryAddressMissing)
                .customerNotes(orig.getCustomerNotes())
                .items(itemDtos)
                .warnings(warnings)
                .estimatedTotal(Math.round(estimatedTotal * 100.0) / 100.0)
                .build();
    }

    @Transactional(readOnly = true)
    public List<RescheduleDtos.RescheduleHistoryDto> getHistoryForRequest(Long requestId) {
        return rescheduleHistoryRepository.findByServiceRequestIdOrderByRescheduledAtDesc(requestId).stream()
                .map(RescheduleDtos.RescheduleHistoryDto::fromEntity)
                .toList();
    }

    public EligibilityResult checkEligibility(ServiceRequest sr, LocalDateTime now) {
        if (!RESCHEDULABLE_STATUSES.contains(sr.getStatus())) {
            return new EligibilityResult(false,
                    "Rescheduling is only allowed for REQUESTED, ASSIGNED, or PICKUP_SCHEDULED bookings.");
        }

        if (sr.getPickedUpAt() != null
                || pickupOtpRepository.existsByServiceRequestIdAndTypeAndVerifiedTrue(
                sr.getId(), PickupOtp.OtpType.PICKUP)) {
            return new EligibilityResult(false, "Already picked up: pickup OTP has been verified.");
        }

        int count = sr.getRescheduleCount() != null ? sr.getRescheduleCount() : 0;
        if (count >= getMaxReschedules()) {
            return new EligibilityResult(false,
                    "Reschedule limit reached (" + count + "/" + getMaxReschedules() + " used).");
        }

        LocalDateTime slotStart = resolveSlotStartDateTime(sr);
        int minHours = getMinHoursBeforeSlot();
        if (slotStart != null && minHours > 0) {
            long minutesUntilSlot = Duration.between(now, slotStart).toMinutes();
            if (minutesUntilSlot < (long) minHours * 60L) {
                return new EligibilityResult(false,
                        "Too close to the slot time (must reschedule at least " + minHours + " hours before slot start).");
            }
        }

        return new EligibilityResult(true, null);
    }

    private LocalDateTime resolveSlotStartDateTime(ServiceRequest sr) {
        LocalDate date = sr.getSlotDate() != null ? sr.getSlotDate() : sr.getBookingDate();
        if (date == null) return null;

        LocalTime startTime = sr.getSlot() != null ? sr.getSlot().getStartTime() : null;
        if (startTime == null && StringUtils.hasText(sr.getBookingTime())) {
            startTime = slotRepository.findByLabelIgnoreCase(sr.getBookingTime().trim())
                    .map(ServiceSlot::getStartTime)
                    .orElseGet(() -> parseTimePrefix(sr.getBookingTime()));
        }
        return startTime != null ? LocalDateTime.of(date, startTime) : LocalDateTime.of(date, LocalTime.of(9, 0));
    }

    private LocalTime parseTimePrefix(String label) {
        if (!StringUtils.hasText(label)) return LocalTime.of(9, 0);
        try {
            String firstPart = label.split("[-–]")[0].trim().toUpperCase(Locale.ENGLISH);
            return LocalTime.parse(firstPart, DateTimeFormatter.ofPattern("hh:mm a", Locale.ENGLISH));
        } catch (Exception ignored) {
            return LocalTime.of(9, 0);
        }
    }

    private LocalDate resolveTargetDate(LocalDate requestedDate, ServiceRequest sr, SlotDtos.SlotBookingConfigDto config) {
        LocalDate minDate = config != null && config.getMinDate() != null ? config.getMinDate() : LocalDate.now();
        if (requestedDate != null && !requestedDate.isBefore(minDate)) {
            return requestedDate;
        }
        LocalDate current = sr.getSlotDate() != null ? sr.getSlotDate() : sr.getBookingDate();
        if (current != null && !current.isBefore(minDate)) {
            return current;
        }
        return minDate;
    }

    private ServiceRequest getOwnedRequestOrThrow(Long requestId, CustomUserDetails currentUser) {
        ServiceRequest sr = serviceRepository.findById(requestId)
                .orElseThrow(() -> new ResourceNotFoundException("Service request not found: " + requestId));
        if (sr.getUser() == null || !sr.getUser().getId().equals(currentUser.getId())) {
            throw new ForbiddenException("You do not own this service request.");
        }
        return sr;
    }

    private Address loadOwnedActiveAddress(Long addressId, Long userId, String kind) {
        Address address = addressRepository.findById(addressId)
                .orElseThrow(() -> new ResourceNotFoundException("Selected " + kind + " address not found."));
        if (address.getUser() == null || !address.getUser().getId().equals(userId) || Boolean.TRUE.equals(address.getArchived())) {
            throw new ForbiddenException("Selected " + kind + " address is unavailable.");
        }
        return address;
    }

    private void notifyOnReschedule(
            ServiceRequest sr,
            LocalDate oldDate,
            String oldLabel,
            LocalDate newDate,
            String newLabel,
            boolean mechanicReacceptanceRequired) {
        String carText = sr.getCar() != null
                ? sr.getCar().getBrand() + " " + sr.getCar().getModel() + " (" + sr.getCar().getNumber() + ")"
                : "Vehicle";

        String customerMsg = "SR-" + sr.getId() + " (" + carText + ") rescheduled from "
                + oldDate + " (" + oldLabel + ") to " + newDate + " (" + newLabel + ").";

        if (sr.getUser() != null) {
            saveInAppNotification(sr.getUser(), customerMsg);
            sendCustomerEmailAndSms(sr, customerMsg);
        }

        if (mechanicReacceptanceRequired && sr.getMechanic() != null) {
            String mechMsg = "Rescheduled: SR-" + sr.getId() + " (" + carText + ") moved from "
                    + oldDate + " (" + oldLabel + ") to " + newDate + " (" + newLabel
                    + "). Previous pickup OTP invalidated. Please accept or decline the new slot.";
            saveInAppNotification(sr.getMechanic(), mechMsg);
        }

        List<User> admins = userRepository.findByRole(User.Role.ADMIN);
        if (admins != null) {
            String adminMsg = "Customer rescheduled SR-" + sr.getId() + " (" + carText + ") to "
                    + newDate + " (" + newLabel + ")."
                    + (mechanicReacceptanceRequired ? " Awaiting mechanic re-acceptance." : "");
            for (User admin : admins) {
                saveInAppNotification(admin, adminMsg);
            }
        }
    }

    private void saveInAppNotification(User recipient, String message) {
        notificationRepository.save(Notification.builder()
                .user(recipient)
                .message(message)
                .createdAt(LocalDateTime.now())
                .isRead(false)
                .build());
    }

    private void sendCustomerEmailAndSms(ServiceRequest sr, String summary) {
        User customer = sr.getUser();
        if (customer == null) return;

        if (smsEnabled && StringUtils.hasText(customer.getPhone())) {
            System.out.printf("[SMS RESCHEDULE] To %s: %s%n", customer.getPhone(), summary);
        }

        if (mailSender != null && StringUtils.hasText(mailUsername) && StringUtils.hasText(customer.getEmail())) {
            try {
                MimeMessage message = mailSender.createMimeMessage();
                MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
                helper.setFrom(mailUsername, "Carlofy Support");
                helper.setTo(customer.getEmail());
                helper.setSubject("Carlofy Booking Rescheduled • SR-" + sr.getId());
                helper.setText(
                        "<div style='font-family:sans-serif;max-width:480px;margin:auto;padding:24px;background:#08090c;color:#fff;border:1px solid #222;border-radius:16px;'>"
                                + "<h2 style='color:#d9ff3f;font-style:italic;margin:0 0 10px;'>BOOKING RESCHEDULED • SR-" + sr.getId() + "</h2>"
                                + "<p style='color:#cbd5e1;font-size:14px;line-height:1.6;'>" + escapeHtml(summary) + "</p>"
                                + "</div>",
                        true
                );
                mailSender.send(message);
            } catch (Exception ex) {
                System.err.println("[EMAIL RESCHEDULE WARNING] Failed to notify customer "
                        + customer.getEmail() + ": " + ex.getMessage());
            }
        }
    }

    private String escapeHtml(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }

    public record EligibilityResult(boolean allowed, String reason) {}
}
