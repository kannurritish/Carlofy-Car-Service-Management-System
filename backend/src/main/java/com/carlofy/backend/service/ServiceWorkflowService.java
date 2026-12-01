package com.carlofy.backend.service;

import com.carlofy.backend.dto.*;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ForbiddenException;
import com.carlofy.backend.exception.InvalidTransitionException;
import com.carlofy.backend.exception.ResourceNotFoundException;
import com.carlofy.backend.model.*;
import com.carlofy.backend.repository.*;
import com.carlofy.backend.security.CustomUserDetails;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class ServiceWorkflowService {

    private final ServiceRepository serviceRepository;
    private final UserRepository userRepository;
    private final JobUpdateRepository jobUpdateRepository;
    private final RepairProofRepository repairProofRepository;
    private final VisualFaultRepository visualFaultRepository;
    private final ReviewRepository reviewRepository;
    private final NotificationRepository notificationRepository;
    private final PickupOtpService pickupOtpService;
    private final PaymentService paymentService;
    private final SlotService slotService;

    @Autowired(required = false)
    private RescheduleHistoryRepository rescheduleHistoryRepository;

    public ServiceRequest getRequestOrThrow(Long requestId) {
        return serviceRepository.findById(requestId)
                .orElseThrow(() -> new ResourceNotFoundException("Service request not found: " + requestId));
    }

    private void assertAssignedMechanic(ServiceRequest request, Long mechanicId) {
        if (request.getMechanic() == null || !request.getMechanic().getId().equals(mechanicId)) {
            throw new ForbiddenException("You are not the assigned mechanic for this service request.");
        }
    }

    private void assertOwningCustomer(ServiceRequest request, Long customerId) {
        if (request.getUser() == null || !request.getUser().getId().equals(customerId)) {
            throw new ForbiddenException("You do not own this service request.");
        }
    }

    private void notifyUser(User user, String message) {
        if (user == null) return;
        notificationRepository.save(Notification.builder()
                .user(user)
                .message(message)
                .createdAt(LocalDateTime.now())
                .isRead(false)
                .build());
    }

    private String carLabel(ServiceRequest request) {
        if (request.getCar() == null) return "your vehicle";
        return request.getCar().getBrand() + " " + request.getCar().getModel() + " (" + request.getCar().getNumber() + ")";
    }

    @Transactional
    public ServiceRequest assignMechanic(Long requestId, Long mechanicId) {
        ServiceRequest request = getRequestOrThrow(requestId);
        String current = request.getStatus();
        if (!ServiceStatus.REQUESTED.name().equals(current)
                && !ServiceStatus.ASSIGNED.name().equals(current)
                && !ServiceStatus.PICKUP_SCHEDULED.name().equals(current)
                && !ServiceStatus.INSPECTION.name().equals(current)) {
            throw new InvalidTransitionException(
                    "Cannot assign or reassign mechanic when request is in status " + current);
        }

        User mechanic = userRepository.findById(mechanicId)
                .orElseThrow(() -> new ResourceNotFoundException("Mechanic not found: " + mechanicId));

        if (mechanic.getRole() != User.Role.MECHANIC) {
            throw new BadRequestException("Selected user is not a mechanic.");
        }
        if (mechanic.getApprovalStatus() != User.ApprovalStatus.APPROVED) {
            throw new BadRequestException("Mechanic must be APPROVED before receiving job assignments.");
        }

        // If reassigning before pickup, invalidate any old PICKUP OTP so new mechanic triggers a fresh one on accept
        if (Boolean.TRUE.equals(request.getPickupRequired())
                && (ServiceStatus.ASSIGNED.name().equals(current) || ServiceStatus.PICKUP_SCHEDULED.name().equals(current))
                && pickupOtpService != null) {
            pickupOtpService.invalidateActiveOtps(
                    requestId, PickupOtp.OtpType.PICKUP, null, User.Role.ADMIN.name(),
                    "Invalidated because coordinator reassigned mechanic");
        }

        request.setMechanic(mechanic);
        request.setAssignedAt(LocalDateTime.now());
        request.setMechanicAcceptedAt(null);
        request.setDeclineReason(null);
        request.setCustomerUnavailableReason(null);
        request.setStatus(ServiceStatus.ASSIGNED.name());
        ServiceRequest saved = serviceRepository.save(request);
        if (pickupOtpService != null) pickupOtpService.attachOtpSummary(saved);

        notifyUser(request.getUser(), "Mechanic " + mechanic.getName() + " has been assigned to your " + carLabel(request) + ".");
        notifyUser(mechanic, "New job assigned: " + request.getServiceType() + " for " + carLabel(request) + " on " + request.getBookingDate() + ".");
        return saved;
    }

    @Transactional
    public ServiceRequest acceptAndStartInspection(Long requestId, Long mechanicId) {
        return acceptJob(requestId, mechanicId);
    }

    @Transactional
    public ServiceRequest acceptJob(Long requestId, Long mechanicId) {
        ServiceRequest request = getRequestOrThrow(requestId);
        assertAssignedMechanic(request, mechanicId);

        if (!ServiceStatus.ASSIGNED.name().equals(request.getStatus())) {
            throw new InvalidTransitionException(
                    "Job can only be accepted from ASSIGNED status. Current status: " + request.getStatus());
        }

        request.setMechanicAcceptedAt(LocalDateTime.now());
        request.setDeclineReason(null);
        request.setCustomerUnavailableReason(null);

        if (Boolean.TRUE.equals(request.getPickupRequired())) {
            request.setStatus(ServiceStatus.PICKUP_SCHEDULED.name());
            ServiceRequest saved = serviceRepository.save(request);

            jobUpdateRepository.save(JobUpdate.builder()
                    .serviceRequest(saved)
                    .mechanic(request.getMechanic())
                    .note("Mechanic accepted pickup assignment. Ready to start pickup trip.")
                    .statusAtUpdate(ServiceStatus.PICKUP_SCHEDULED.name())
                    .createdAt(LocalDateTime.now())
                    .build());

            notifyUser(request.getUser(), "Mechanic " + request.getMechanic().getName() + " accepted your pickup for " + carLabel(request) + ".");
            return saved;
        }

        request.setStatus(ServiceStatus.INSPECTION.name());
        ServiceRequest saved = serviceRepository.save(request);

        jobUpdateRepository.save(JobUpdate.builder()
                .serviceRequest(saved)
                .mechanic(request.getMechanic())
                .note("Mechanic accepted the job and started vehicle inspection.")
                .statusAtUpdate(ServiceStatus.INSPECTION.name())
                .createdAt(LocalDateTime.now())
                .build());

        notifyUser(request.getUser(), "Inspection started for " + carLabel(request) + " by " + request.getMechanic().getName() + ".");
        return saved;
    }

    @Transactional
    public ServiceRequest declineJob(Long requestId, Long mechanicId, String reason) {
        ServiceRequest request = getRequestOrThrow(requestId);
        assertAssignedMechanic(request, mechanicId);

        String current = request.getStatus();
        if (!ServiceStatus.ASSIGNED.name().equals(current)
                && !ServiceStatus.PICKUP_SCHEDULED.name().equals(current)) {
            throw new InvalidTransitionException(
                    "Job can only be declined before pickup/inspection begins. Current status: " + current);
        }

        User mechanic = request.getMechanic();
        if (pickupOtpService != null) {
            pickupOtpService.invalidateActiveOtps(
                    requestId, PickupOtp.OtpType.PICKUP, mechanicId, User.Role.MECHANIC.name(),
                    "Invalidated because mechanic declined: " + reason);
        }

        request.setMechanic(null);
        request.setAssignedAt(null);
        request.setMechanicAcceptedAt(null);
        request.setDeclineReason(reason);
        request.setCustomerUnavailableReason(null);
        request.setStatus(ServiceStatus.REQUESTED.name());
        ServiceRequest saved = serviceRepository.save(request);

        jobUpdateRepository.save(JobUpdate.builder()
                .serviceRequest(saved)
                .mechanic(mechanic)
                .note("Mechanic declined job and returned it to coordinator. Reason: " + reason)
                .statusAtUpdate(ServiceStatus.REQUESTED.name())
                .createdAt(LocalDateTime.now())
                .build());

        notifyUser(request.getUser(), "Your service request SR-" + request.getId() + " is being reassigned to another mechanic.");
        if (pickupOtpService != null) pickupOtpService.attachOtpSummary(saved);
        return saved;
    }

    @Transactional(noRollbackFor = {BadRequestException.class, InvalidTransitionException.class})
    public ServiceRequest verifyPickupOtp(Long requestId, Long mechanicId, String otp) {
        ServiceRequest request = getRequestOrThrow(requestId);
        assertAssignedMechanic(request, mechanicId);

        if (!Boolean.TRUE.equals(request.getPickupRequired())) {
            throw new InvalidTransitionException("Pickup OTP is not used for self drop-off requests.");
        }
        if (!ServiceStatus.VIDEO_VERIFIED.name().equals(request.getStatus()) || request.getPickedUpAt() != null) {
            throw new InvalidTransitionException(
                    "Pickup OTP can only be verified after pickup condition video is verified (VIDEO_VERIFIED). Current status: " + request.getStatus());
        }

        pickupOtpService.verifyOtp(request, PickupOtp.OtpType.PICKUP, otp, request.getMechanic());

        request.setStatus(ServiceStatus.PICKED_UP.name());
        request.setPickedUpAt(LocalDateTime.now());
        request.setCustomerUnavailableReason(null);
        ServiceRequest saved = serviceRepository.save(request);
        pickupOtpService.attachOtpSummary(saved);

        jobUpdateRepository.save(JobUpdate.builder()
                .serviceRequest(saved)
                .mechanic(request.getMechanic())
                .note("Vehicle pickup verified via 6-digit OTP.")
                .statusAtUpdate(ServiceStatus.PICKED_UP.name())
                .createdAt(LocalDateTime.now())
                .build());

        notifyUser(request.getUser(), "Vehicle picked up! " + request.getMechanic().getName() + " has collected " + carLabel(request) + ".");
        return saved;
    }

    @Transactional
    public ServiceRequest startInspectionAfterPickup(Long requestId, Long mechanicId) {
        ServiceRequest request = getRequestOrThrow(requestId);
        assertAssignedMechanic(request, mechanicId);

        if (!ServiceStatus.PICKED_UP.name().equals(request.getStatus())) {
            throw new InvalidTransitionException(
                    "Inspection can only start after PICKED_UP. Current status: " + request.getStatus());
        }

        request.setStatus(ServiceStatus.INSPECTION.name());
        ServiceRequest saved = serviceRepository.save(request);
        if (pickupOtpService != null) pickupOtpService.attachOtpSummary(saved);

        jobUpdateRepository.save(JobUpdate.builder()
                .serviceRequest(saved)
                .mechanic(request.getMechanic())
                .note("Vehicle reached workshop bay. Inspection started.")
                .statusAtUpdate(ServiceStatus.INSPECTION.name())
                .createdAt(LocalDateTime.now())
                .build());

        notifyUser(request.getUser(), "Inspection started at workshop for " + carLabel(request) + ".");
        return saved;
    }

    @Transactional
    public ServiceRequest markCustomerUnavailable(Long requestId, Long mechanicId, String reason) {
        ServiceRequest request = getRequestOrThrow(requestId);
        assertAssignedMechanic(request, mechanicId);

        String current = request.getStatus();
        if (!ServiceStatus.PICKUP_SCHEDULED.name().equals(current)
                && !ServiceStatus.OUT_FOR_DELIVERY.name().equals(current)) {
            throw new InvalidTransitionException(
                    "Customer unavailability can only be marked during PICKUP_SCHEDULED or OUT_FOR_DELIVERY. Current status: " + current);
        }

        PickupOtp.OtpType type = ServiceStatus.PICKUP_SCHEDULED.name().equals(current)
                ? PickupOtp.OtpType.PICKUP
                : PickupOtp.OtpType.DELIVERY;
        if (pickupOtpService != null) {
            pickupOtpService.invalidateActiveOtps(
                    requestId, type, mechanicId, User.Role.MECHANIC.name(),
                    "Invalidated — customer unavailable: " + reason);
        }

        request.setCustomerUnavailableReason(reason);
        ServiceRequest saved = serviceRepository.save(request);
        if (pickupOtpService != null) pickupOtpService.attachOtpSummary(saved);

        jobUpdateRepository.save(JobUpdate.builder()
                .serviceRequest(saved)
                .mechanic(request.getMechanic())
                .note("Customer unavailable during " + current.replace("_", " ").toLowerCase() + ": " + reason)
                .statusAtUpdate(current)
                .createdAt(LocalDateTime.now())
                .build());

        notifyUser(request.getUser(), "Handover for SR-" + request.getId() + " could not be completed (" + reason + "). Coordinator will reschedule.");
        return saved;
    }

    @Transactional
    public ServiceRequest rescheduleByAdmin(Long requestId, Long adminId, PickupOtpDtos.RescheduleRequest payload) {
        ServiceRequest request = getRequestOrThrow(requestId);
        if (!Boolean.TRUE.equals(request.getPickupRequired())) {
            throw new BadRequestException("Only pickup & delivery requests can be rescheduled for OTP handover.");
        }
        String current = request.getStatus();
        if (!ServiceStatus.PICKUP_SCHEDULED.name().equals(current)
                && !ServiceStatus.OUT_FOR_DELIVERY.name().equals(current)) {
            throw new InvalidTransitionException(
                    "Request can only be rescheduled in PICKUP_SCHEDULED or OUT_FOR_DELIVERY. Current status: " + current);
        }

        if (payload != null && (payload.getSlotId() != null || StringUtils.hasText(payload.getBookingDate()) || StringUtils.hasText(payload.getBookingTime()))) {
            java.time.LocalDate targetDate = StringUtils.hasText(payload.getBookingDate())
                    ? java.time.LocalDate.parse(payload.getBookingDate().trim())
                    : (request.getSlotDate() != null ? request.getSlotDate() : request.getBookingDate());
            Long currentSlotIfSameDate = (request.getSlot() != null && targetDate != null && targetDate.equals(request.getSlotDate()))
                    ? request.getSlot().getId()
                    : null;
            if (slotService != null) {
                ServiceSlot targetSlot = slotService.reserveAndValidateSlot(
                        payload.getSlotId() != null ? payload.getSlotId() : (request.getSlot() != null ? request.getSlot().getId() : null),
                        StringUtils.hasText(payload.getBookingTime()) ? payload.getBookingTime() : request.getBookingTime(),
                        targetDate,
                        currentSlotIfSameDate);
                request.setSlot(targetSlot);
                request.setSlotDate(targetDate);
                request.setBookingDate(targetDate);
                request.setBookingTime(targetSlot.getLabel());
            } else {
                request.setBookingDate(targetDate);
                request.setSlotDate(targetDate);
                if (StringUtils.hasText(payload.getBookingTime())) {
                    request.setBookingTime(payload.getBookingTime().trim());
                }
            }
        }
        request.setCustomerUnavailableReason(null);
        ServiceRequest saved = serviceRepository.save(request);

        PickupOtp.OtpType type = ServiceStatus.PICKUP_SCHEDULED.name().equals(current)
                ? PickupOtp.OtpType.PICKUP
                : PickupOtp.OtpType.DELIVERY;

        if (pickupOtpService != null) {
            pickupOtpService.generateAndSendOtp(
                    saved, type, adminId, User.Role.ADMIN.name(),
                    "Rescheduled pickup/delivery window by admin");
            pickupOtpService.attachOtpSummary(saved);
        }

        if (request.getMechanic() != null) {
            notifyUser(request.getMechanic(), "SR-" + request.getId() + " rescheduled to " + saved.getBookingDate() + " " + saved.getBookingTime() + ". New OTP sent to customer.");
        }
        User rescheduleAuthor = request.getMechanic() != null
                ? request.getMechanic()
                : (adminId != null ? userRepository.findById(adminId).orElse(null) : null);
        if (rescheduleAuthor != null) {
            jobUpdateRepository.save(JobUpdate.builder()
                    .serviceRequest(saved)
                    .mechanic(rescheduleAuthor)
                    .note("Coordinator rescheduled handover to " + saved.getBookingDate() + " " + saved.getBookingTime() + " and issued a new OTP.")
                    .statusAtUpdate(current)
                    .createdAt(LocalDateTime.now())
                    .build());
        }
        return saved;
    }

    @Transactional
    public ServiceRequest verifyFault(Long requestId, Long mechanicId, VerifyFaultRequest payload) {
        ServiceRequest request = getRequestOrThrow(requestId);
        assertAssignedMechanic(request, mechanicId);

        if (ServiceStatus.PICKED_UP.name().equals(request.getStatus())) {
            request.setStatus(ServiceStatus.INSPECTION.name());
        } else if (!ServiceStatus.INSPECTION.name().equals(request.getStatus())) {
            throw new InvalidTransitionException(
                    "Fault verification is only allowed during INSPECTION. Current status: " + request.getStatus());
        }

        request.setFaultVerified(true);
        request.setFaultVerificationNotes(payload.getFaultVerificationNotes());
        ServiceRequest saved = serviceRepository.save(request);

        if (payload.getVisualFaultId() != null) {
            VisualFault vf = visualFaultRepository.findById(payload.getVisualFaultId())
                    .orElseThrow(() -> new ResourceNotFoundException("Visual fault not found: " + payload.getVisualFaultId()));
            if (StringUtils.hasText(payload.getDetectedFault())) {
                vf.setDetectedFault(payload.getDetectedFault());
            } else {
                vf.setDetectedFault(payload.getFaultVerificationNotes());
            }
            if (StringUtils.hasText(payload.getTechnicianRecommendations())) {
                vf.setTechnicianRecommendations(payload.getTechnicianRecommendations());
            }
            vf.setStatus("REVIEWED");
            vf.setConfidenceScore(1.0);
            visualFaultRepository.save(vf);
        }

        jobUpdateRepository.save(JobUpdate.builder()
                .serviceRequest(saved)
                .mechanic(request.getMechanic())
                .note("Fault verified: " + payload.getFaultVerificationNotes())
                .statusAtUpdate(saved.getStatus())
                .createdAt(LocalDateTime.now())
                .build());

        notifyUser(request.getUser(), "Fault inspection verified for " + carLabel(request) + ": " + payload.getFaultVerificationNotes());
        return saved;
    }

    @Transactional
    public ServiceRequest sendEstimate(Long requestId, Long mechanicId, SendEstimateRequest payload) {
        ServiceRequest request = getRequestOrThrow(requestId);
        assertAssignedMechanic(request, mechanicId);

        String current = request.getStatus();
        if (!ServiceStatus.INSPECTION.name().equals(current)
                && !ServiceStatus.ESTIMATE_REJECTED.name().equals(current)) {
            throw new InvalidTransitionException(
                    "Estimate can only be sent from INSPECTION or ESTIMATE_REJECTED status. Current status: " + current);
        }

        request.setEstimateAmount(payload.getEstimateAmount());
        if (payload.getLaborCost() != null) {
            request.setLaborCost(payload.getLaborCost());
        }
        if (payload.getPartsCost() != null) {
            request.setPartsCost(payload.getPartsCost());
        }
        if (StringUtils.hasText(payload.getNote())) {
            request.setTechnicianNotes(payload.getNote());
        }
        request.setEstimateStatus(ServiceRequest.EstimateStatus.PENDING);
        request.setStatus(ServiceStatus.ESTIMATE_SENT.name());
        ServiceRequest saved = serviceRepository.save(request);

        String noteText = StringUtils.hasText(payload.getNote())
                ? "Estimate sent (₹" + payload.getEstimateAmount() + "): " + payload.getNote()
                : "Estimate sent for customer approval: ₹" + payload.getEstimateAmount();

        jobUpdateRepository.save(JobUpdate.builder()
                .serviceRequest(saved)
                .mechanic(request.getMechanic())
                .note(noteText)
                .statusAtUpdate(ServiceStatus.ESTIMATE_SENT.name())
                .createdAt(LocalDateTime.now())
                .build());

        notifyUser(request.getUser(), "New repair estimate of ₹" + payload.getEstimateAmount() + " sent for " + carLabel(request) + ". Please approve or reject.");
        return saved;
    }

    @Transactional
    public ServiceRequest decideEstimate(Long requestId, Long customerId, boolean approve) {
        ServiceRequest request = getRequestOrThrow(requestId);
        assertOwningCustomer(request, customerId);

        if (!ServiceStatus.ESTIMATE_SENT.name().equals(request.getStatus())) {
            throw new InvalidTransitionException(
                    "Estimate decision is only allowed when status is ESTIMATE_SENT. Current status: " + request.getStatus());
        }

        if (approve) {
            request.setEstimateStatus(ServiceRequest.EstimateStatus.APPROVED);
            request.setStatus(ServiceStatus.ESTIMATE_APPROVED.name());
            if (request.getEstimateAmount() != null) {
                request.setCost(request.getEstimateAmount());
            }
        } else {
            request.setEstimateStatus(ServiceRequest.EstimateStatus.REJECTED);
            request.setStatus(ServiceStatus.ESTIMATE_REJECTED.name());
        }

        ServiceRequest saved = serviceRepository.save(request);

        if (request.getMechanic() != null) {
            String decision = approve ? "APPROVED" : "REJECTED";
            notifyUser(request.getMechanic(), "Customer " + decision + " the estimate for " + carLabel(request) + " (Request #" + request.getId() + ").");
        }
        return saved;
    }

    @Transactional
    public ServiceRequest startRepairWork(Long requestId, Long mechanicId) {
        ServiceRequest request = getRequestOrThrow(requestId);
        assertAssignedMechanic(request, mechanicId);

        String current = request.getStatus();
        if (!ServiceStatus.ESTIMATE_APPROVED.name().equals(current)
                && !ServiceStatus.ESTIMATE_REJECTED.name().equals(current)) {
            throw new InvalidTransitionException(
                    "Repair work can only start after estimate response (ESTIMATE_APPROVED or ESTIMATE_REJECTED). Current status: " + current);
        }

        request.setStatus(ServiceStatus.IN_PROGRESS.name());
        ServiceRequest saved = serviceRepository.save(request);

        jobUpdateRepository.save(JobUpdate.builder()
                .serviceRequest(saved)
                .mechanic(request.getMechanic())
                .note("Repair work is now in progress.")
                .statusAtUpdate(ServiceStatus.IN_PROGRESS.name())
                .createdAt(LocalDateTime.now())
                .build());

        notifyUser(request.getUser(), "Repair work has begun on " + carLabel(request) + ".");
        return saved;
    }

    @Transactional
    public JobUpdate addJobUpdate(Long requestId, Long mechanicId, JobUpdateRequest payload) {
        ServiceRequest request = getRequestOrThrow(requestId);
        assertAssignedMechanic(request, mechanicId);

        String current = request.getStatus();
        if (ServiceStatus.REQUESTED.name().equals(current)
                || ServiceStatus.ASSIGNED.name().equals(current)
                || ServiceStatus.COMPLETED.name().equals(current)
                || ServiceStatus.DELIVERED.name().equals(current)
                || ServiceStatus.CLOSED.name().equals(current)) {
            throw new InvalidTransitionException(
                    "Cannot add progress updates while service is in status " + current);
        }

        if (Boolean.TRUE.equals(payload.getMoveToInProgress())
                && (ServiceStatus.ESTIMATE_APPROVED.name().equals(current) || ServiceStatus.ESTIMATE_REJECTED.name().equals(current))) {
            request.setStatus(ServiceStatus.IN_PROGRESS.name());
            request = serviceRepository.save(request);
        }

        JobUpdate update = JobUpdate.builder()
                .serviceRequest(request)
                .mechanic(request.getMechanic())
                .note(payload.getNote())
                .mediaUrl(payload.getMediaUrl())
                .statusAtUpdate(request.getStatus())
                .createdAt(LocalDateTime.now())
                .build();

        JobUpdate saved = jobUpdateRepository.save(update);
        notifyUser(request.getUser(), "New repair progress update on " + carLabel(request) + ": " + payload.getNote());
        return saved;
    }

    @Transactional
    public ServiceRequest completeJob(Long requestId, Long mechanicId, CompleteJobRequest payload) {
        ServiceRequest request = getRequestOrThrow(requestId);
        assertAssignedMechanic(request, mechanicId);

        if (!ServiceStatus.IN_PROGRESS.name().equals(request.getStatus())) {
            throw new InvalidTransitionException(
                    "Job can only be marked COMPLETED from IN_PROGRESS status. Current status: " + request.getStatus());
        }

        if (payload != null) {
            if (StringUtils.hasText(payload.getTechnicianNotes())) {
                request.setTechnicianNotes(payload.getTechnicianNotes());
            }
            if (payload.getHealthImpact() != null) {
                request.setHealthImpact(payload.getHealthImpact());
            }
        }

        request.setStatus(ServiceStatus.COMPLETED.name());
        ServiceRequest saved = serviceRepository.save(request);

        if (paymentService != null) {
            paymentService.lockBillOnCompletion(saved);
        }

        String completionNote = (payload != null && StringUtils.hasText(payload.getNote()))
                ? payload.getNote()
                : "Repair work completed and quality checked.";

        jobUpdateRepository.save(JobUpdate.builder()
                .serviceRequest(saved)
                .mechanic(request.getMechanic())
                .note(completionNote)
                .mediaUrl(payload != null ? payload.getMediaUrl() : null)
                .statusAtUpdate(ServiceStatus.COMPLETED.name())
                .createdAt(LocalDateTime.now())
                .build());

        if (Boolean.TRUE.equals(saved.getPickupRequired())) {
            saved.setStatus(ServiceStatus.OUT_FOR_DELIVERY.name());
            saved = serviceRepository.save(saved);

            jobUpdateRepository.save(JobUpdate.builder()
                    .serviceRequest(saved)
                    .mechanic(request.getMechanic())
                    .note("Service completed. Vehicle is ready for return delivery trip and condition video verification.")
                    .statusAtUpdate(ServiceStatus.OUT_FOR_DELIVERY.name())
                    .createdAt(LocalDateTime.now())
                    .build());

            notifyUser(request.getUser(), "Service completed for " + carLabel(request) + ". Mechanic will start the return delivery trip shortly.");
        } else {
            notifyUser(request.getUser(), "Service completed and ready for collection (" + carLabel(request) + "). Pay via UPI app (PhonePe, Paytm, GPay) or Cash at handover.");
        }
        if (paymentService != null) {
            paymentService.attachPaymentSummary(saved);
        }
        return saved;
    }

    @Transactional(noRollbackFor = {BadRequestException.class, InvalidTransitionException.class})
    public ServiceRequest verifyDeliveryOtp(Long requestId, Long mechanicId, String otp) {
        ServiceRequest request = getRequestOrThrow(requestId);
        assertAssignedMechanic(request, mechanicId);

        if (!Boolean.TRUE.equals(request.getPickupRequired())) {
            throw new InvalidTransitionException("Delivery OTP is not used for self drop-off requests.");
        }
        if (!ServiceStatus.VIDEO_VERIFIED.name().equals(request.getStatus()) || request.getPickedUpAt() == null) {
            throw new InvalidTransitionException(
                    "Delivery OTP can only be verified after delivery condition video is verified (VIDEO_VERIFIED). Current status: " + request.getStatus());
        }

        pickupOtpService.verifyOtp(request, PickupOtp.OtpType.DELIVERY, otp, request.getMechanic());

        request.setStatus(ServiceStatus.DELIVERED.name());
        request.setDeliveredAt(LocalDateTime.now());
        request.setCustomerUnavailableReason(null);
        ServiceRequest saved = serviceRepository.save(request);
        pickupOtpService.attachOtpSummary(saved);
        if (paymentService != null) paymentService.attachPaymentSummary(saved);

        jobUpdateRepository.save(JobUpdate.builder()
                .serviceRequest(saved)
                .mechanic(request.getMechanic())
                .note("Vehicle delivered and handover verified via 6-digit Delivery OTP. Collect UPI app or Cash payment on-site.")
                .statusAtUpdate(ServiceStatus.DELIVERED.name())
                .createdAt(LocalDateTime.now())
                .build());

        notifyUser(request.getUser(), "Your vehicle " + carLabel(request) + " has been delivered! Please complete payment with the mechanic via UPI (PhonePe/Paytm/GPay) or Cash.");
        return saved;
    }

    @Transactional
    public ServiceRequest handoverSelfDropoff(Long requestId, Long actorId, boolean isAdmin) {
        ServiceRequest request = getRequestOrThrow(requestId);
        if (!isAdmin) {
            assertAssignedMechanic(request, actorId);
        }
        if (Boolean.TRUE.equals(request.getPickupRequired())) {
            throw new InvalidTransitionException("Pickup & delivery vehicles must complete Delivery OTP verification before closing.");
        }
        if (!ServiceStatus.COMPLETED.name().equals(request.getStatus())) {
            throw new InvalidTransitionException(
                    "Self drop-off handover is allowed only when status is COMPLETED. Current status: " + request.getStatus());
        }
        if (paymentService != null && !paymentService.isRequestPaid(request)) {
            throw new InvalidTransitionException(
                    "Payment must be confirmed as PAID before handing over the vehicle.");
        }

        request.setStatus(ServiceStatus.CLOSED.name());
        ServiceRequest saved = serviceRepository.save(request);
        if (paymentService != null) paymentService.attachPaymentSummary(saved);

        User handoverAuthor = request.getMechanic() != null
                ? request.getMechanic()
                : (actorId != null ? userRepository.findById(actorId).orElse(null) : null);
        if (handoverAuthor != null) {
            jobUpdateRepository.save(JobUpdate.builder()
                    .serviceRequest(saved)
                    .mechanic(handoverAuthor)
                    .note("Payment confirmed and vehicle handed over to customer at workshop. Service closed.")
                    .statusAtUpdate(ServiceStatus.CLOSED.name())
                    .createdAt(LocalDateTime.now())
                    .build());
        }

        notifyUser(request.getUser(), "Vehicle handed over for " + carLabel(request) + "! Thank you for choosing Carlofy.");
        return saved;
    }

    @Transactional
    public ServiceRequest closeDeliveredJob(Long requestId, CustomUserDetails actor) {
        ServiceRequest request = getRequestOrThrow(requestId);
        if ("CUSTOMER".equals(actor.getRole())) {
            assertOwningCustomer(request, actor.getId());
        }
        String allowed = Boolean.TRUE.equals(request.getPickupRequired())
                ? ServiceStatus.DELIVERED.name()
                : ServiceStatus.COMPLETED.name();
        if (!allowed.equals(request.getStatus())) {
            throw new InvalidTransitionException(
                    "Request can only be closed after status is " + allowed + ". Current status: " + request.getStatus());
        }
        if (paymentService != null && !paymentService.isRequestPaid(request)) {
            throw new InvalidTransitionException(
                    "Payment must be confirmed as PAID before closing this service request.");
        }
        request.setStatus(ServiceStatus.CLOSED.name());
        ServiceRequest saved = serviceRepository.save(request);
        if (pickupOtpService != null) pickupOtpService.attachOtpSummary(saved);
        if (paymentService != null) paymentService.attachPaymentSummary(saved);
        return saved;
    }

    @Transactional
    public Review submitReview(Long requestId, Long customerId, ReviewRequest payload) {
        ServiceRequest request = getRequestOrThrow(requestId);
        assertOwningCustomer(request, customerId);

        boolean pickupFlow = Boolean.TRUE.equals(request.getPickupRequired());
        boolean alreadyClosed = ServiceStatus.CLOSED.name().equals(request.getStatus());
        boolean validForReview = alreadyClosed || (pickupFlow
                ? ServiceStatus.DELIVERED.name().equals(request.getStatus())
                : ServiceStatus.COMPLETED.name().equals(request.getStatus()));
        if (!validForReview) {
            throw new InvalidTransitionException(
                    pickupFlow
                            ? "Review can only be submitted once vehicle is DELIVERED or CLOSED. Current status: " + request.getStatus()
                            : "Review can only be submitted once service is COMPLETED or CLOSED. Current status: " + request.getStatus());
        }
        if (!alreadyClosed && paymentService != null && !paymentService.isRequestPaid(request)) {
            throw new InvalidTransitionException("Payment must be confirmed as PAID before closing this service request.");
        }

        if (reviewRepository.existsByServiceRequestId(requestId)) {
            throw new BadRequestException("A review has already been submitted for this service request.");
        }

        Review review = Review.builder()
                .serviceRequest(request)
                .customer(request.getUser())
                .mechanic(request.getMechanic())
                .rating(payload.getRating())
                .comment(payload.getComment())
                .createdAt(LocalDateTime.now())
                .build();

        Review savedReview = reviewRepository.save(review);

        request.setStatus(ServiceStatus.CLOSED.name());
        serviceRepository.save(request);

        if (request.getMechanic() != null) {
            notifyUser(request.getMechanic(), "Customer left a " + payload.getRating() + "-star review for " + carLabel(request) + ".");
        }
        return savedReview;
    }

    @Transactional(readOnly = true)
    public List<JobUpdate> getJobUpdatesForActor(Long requestId, CustomUserDetails actor) {
        ServiceRequest request = getRequestOrThrow(requestId);
        assertCanViewRequest(request, actor);
        if (pickupOtpService != null) pickupOtpService.attachOtpSummary(request);
        if (paymentService != null) paymentService.attachPaymentSummary(request);
        return jobUpdateRepository.findByServiceRequestIdOrderByCreatedAtAsc(requestId);
    }

    @Transactional(readOnly = true)
    public ServiceJobDetailResponse getJobDetails(Long requestId, CustomUserDetails actor) {
        ServiceRequest request = getRequestOrThrow(requestId);
        assertCanViewRequest(request, actor);
        if (pickupOtpService != null) pickupOtpService.attachOtpSummary(request);
        if (paymentService != null) paymentService.attachPaymentSummary(request);

        List<JobUpdate> updates = jobUpdateRepository.findByServiceRequestIdOrderByCreatedAtAsc(requestId);
        List<RepairProof> proofs = repairProofRepository.findByServiceRequestId(requestId);
        List<VisualFault> visualFaults = request.getCar() != null
                ? visualFaultRepository.findByCarIdOrderByCreatedAtDesc(request.getCar().getId())
                : List.of();
        Review review = reviewRepository.findByServiceRequestId(requestId).orElse(null);
        List<RescheduleDtos.RescheduleHistoryDto> rescheduleHistory = rescheduleHistoryRepository == null
                ? List.of()
                : rescheduleHistoryRepository.findByServiceRequestIdOrderByRescheduledAtDesc(requestId).stream()
                .map(RescheduleDtos.RescheduleHistoryDto::fromEntity)
                .toList();

        return ServiceJobDetailResponse.builder()
                .serviceRequest(request)
                .jobUpdates(updates)
                .repairProofs(proofs)
                .visualFaults(visualFaults)
                .review(review)
                .rescheduleHistory(rescheduleHistory)
                .build();
    }

    public void assertCanViewRequest(ServiceRequest request, CustomUserDetails actor) {
        String role = actor.getRole();
        if ("ADMIN".equals(role)) {
            return;
        }
        if ("CUSTOMER".equals(role) && request.getUser() != null && request.getUser().getId().equals(actor.getId())) {
            return;
        }
        if ("MECHANIC".equals(role) && request.getMechanic() != null && request.getMechanic().getId().equals(actor.getId())) {
            return;
        }
        throw new ForbiddenException("You do not have permission to view this service request.");
    }
}
