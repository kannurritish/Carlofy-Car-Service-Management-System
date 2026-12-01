package com.carlofy.backend.service;

import com.carlofy.backend.dto.CompleteJobRequest;
import com.carlofy.backend.dto.JobUpdateRequest;
import com.carlofy.backend.dto.ReviewRequest;
import com.carlofy.backend.dto.SendEstimateRequest;
import com.carlofy.backend.dto.VerifyFaultRequest;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ForbiddenException;
import com.carlofy.backend.exception.InvalidTransitionException;
import com.carlofy.backend.model.Car;
import com.carlofy.backend.model.JobUpdate;
import com.carlofy.backend.model.PickupOtp;
import com.carlofy.backend.model.Review;
import com.carlofy.backend.model.ServiceRequest;
import com.carlofy.backend.model.User;
import com.carlofy.backend.repository.JobUpdateRepository;
import com.carlofy.backend.repository.NotificationRepository;
import com.carlofy.backend.repository.RepairProofRepository;
import com.carlofy.backend.repository.ReviewRepository;
import com.carlofy.backend.repository.ServiceRepository;
import com.carlofy.backend.repository.UserRepository;
import com.carlofy.backend.repository.VisualFaultRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ServiceWorkflowServiceTest {

    @Mock private ServiceRepository serviceRepository;
    @Mock private UserRepository userRepository;
    @Mock private JobUpdateRepository jobUpdateRepository;
    @Mock private RepairProofRepository repairProofRepository;
    @Mock private VisualFaultRepository visualFaultRepository;
    @Mock private ReviewRepository reviewRepository;
    @Mock private NotificationRepository notificationRepository;
    @Mock private PickupOtpService pickupOtpService;
    @Mock private PaymentService paymentService;
    @Mock private SlotService slotService;

    @InjectMocks
    private ServiceWorkflowService workflowService;

    private User customer;
    private User mechanic;
    private User pendingMechanic;
    private ServiceRequest request;

    @BeforeEach
    void setUp() {
        customer = User.builder()
                .id(1L).email("cust@example.com").name("Alice").role(User.Role.CUSTOMER)
                .approvalStatus(User.ApprovalStatus.APPROVED).build();
        mechanic = User.builder()
                .id(2L).email("mech@example.com").name("Bob").role(User.Role.MECHANIC)
                .specialization("Engine").experienceYears(5).availability(true)
                .approvalStatus(User.ApprovalStatus.APPROVED).build();
        pendingMechanic = User.builder()
                .id(3L).email("pend@example.com").name("Charlie").role(User.Role.MECHANIC)
                .approvalStatus(User.ApprovalStatus.PENDING).build();

        Car car = Car.builder().id(10L).brand("Toyota").model("Camry").number("KA01AB1234").user(customer).build();
        request = ServiceRequest.builder()
                .id(100L).user(customer).car(car).serviceType("Brake Service")
                .status("REQUESTED").requestDate(LocalDate.now()).bookingDate(LocalDate.now())
                .bookingTime("10:00 AM").estimateStatus(ServiceRequest.EstimateStatus.NONE).build();
    }

    @Test
    void fullWorkflowTransitionsSucceed() {
        when(serviceRepository.findById(100L)).thenReturn(Optional.of(request));
        when(userRepository.findById(2L)).thenReturn(Optional.of(mechanic));
        when(serviceRepository.save(any(ServiceRequest.class))).thenAnswer(i -> i.getArgument(0));
        when(jobUpdateRepository.save(any(JobUpdate.class))).thenAnswer(i -> i.getArgument(0));
        when(reviewRepository.existsByServiceRequestId(100L)).thenReturn(false);
        when(reviewRepository.save(any(Review.class))).thenAnswer(i -> i.getArgument(0));
        when(paymentService.isRequestPaid(any(ServiceRequest.class))).thenReturn(true);

        // 1. Admin assigns mechanic: REQUESTED -> ASSIGNED
        ServiceRequest assigned = workflowService.assignMechanic(100L, 2L);
        assertEquals("ASSIGNED", assigned.getStatus());
        assertNotNull(assigned.getAssignedAt());

        // 2. Mechanic accepts: ASSIGNED -> INSPECTION
        ServiceRequest inspecting = workflowService.acceptAndStartInspection(100L, 2L);
        assertEquals("INSPECTION", inspecting.getStatus());

        // 3. Mechanic verifies fault
        VerifyFaultRequest vf = new VerifyFaultRequest();
        vf.setFaultVerificationNotes("Rear brake pads worn below 2mm");
        ServiceRequest verified = workflowService.verifyFault(100L, 2L, vf);
        assertTrue(verified.getFaultVerified());

        // 4. Mechanic sends estimate: INSPECTION -> ESTIMATE_SENT
        SendEstimateRequest est = new SendEstimateRequest();
        est.setEstimateAmount(2500.0);
        est.setNote("Includes OEM brake pads");
        ServiceRequest estSent = workflowService.sendEstimate(100L, 2L, est);
        assertEquals("ESTIMATE_SENT", estSent.getStatus());
        assertEquals(ServiceRequest.EstimateStatus.PENDING, estSent.getEstimateStatus());

        // 5. Customer approves estimate: ESTIMATE_SENT -> ESTIMATE_APPROVED
        ServiceRequest approved = workflowService.decideEstimate(100L, 1L, true);
        assertEquals("ESTIMATE_APPROVED", approved.getStatus());
        assertEquals(ServiceRequest.EstimateStatus.APPROVED, approved.getEstimateStatus());
        assertEquals(2500.0, approved.getCost());

        // 6. Mechanic starts repair: ESTIMATE_APPROVED -> IN_PROGRESS
        ServiceRequest inProgress = workflowService.startRepairWork(100L, 2L);
        assertEquals("IN_PROGRESS", inProgress.getStatus());

        // 7. Mechanic posts update
        JobUpdateRequest upd = new JobUpdateRequest();
        upd.setNote("Installed new brake pads");
        JobUpdate savedUpd = workflowService.addJobUpdate(100L, 2L, upd);
        assertEquals("IN_PROGRESS", savedUpd.getStatusAtUpdate());

        // 8. Mechanic completes job: IN_PROGRESS -> COMPLETED
        CompleteJobRequest comp = new CompleteJobRequest();
        comp.setTechnicianNotes("Road test passed");
        comp.setHealthImpact(12);
        ServiceRequest completed = workflowService.completeJob(100L, 2L, comp);
        assertEquals("COMPLETED", completed.getStatus());

        // 9. Customer submits review: COMPLETED -> CLOSED
        ReviewRequest revReq = new ReviewRequest();
        revReq.setRating(5);
        revReq.setComment("Great work!");
        Review review = workflowService.submitReview(100L, 1L, revReq);
        assertEquals(5, review.getRating());
        assertEquals("CLOSED", request.getStatus());
    }

    @Test
    void rejectsPendingMechanicAssignmentAndInvalidTransitions() {
        when(serviceRepository.findById(100L)).thenReturn(Optional.of(request));
        when(userRepository.findById(3L)).thenReturn(Optional.of(pendingMechanic));

        assertThrows(BadRequestException.class, () -> workflowService.assignMechanic(100L, 3L));

        // Cannot complete a job that is still REQUESTED
        request.setMechanic(mechanic);
        assertThrows(InvalidTransitionException.class, () -> workflowService.completeJob(100L, 2L, null));

        // Wrong mechanic cannot accept job
        request.setStatus("ASSIGNED");
        assertThrows(ForbiddenException.class, () -> workflowService.acceptAndStartInspection(100L, 999L));
    }

    @Test
    void pickupFlowRequiresOtpForPickupAndDeliveryAndAllowsDecline() {
        request.setPickupRequired(true);
        request.setDropoffType("PICKUP_DELIVERY");

        when(serviceRepository.findById(100L)).thenReturn(Optional.of(request));
        when(userRepository.findById(2L)).thenReturn(Optional.of(mechanic));
        when(serviceRepository.save(any(ServiceRequest.class))).thenAnswer(i -> i.getArgument(0));
        when(jobUpdateRepository.save(any(JobUpdate.class))).thenAnswer(i -> i.getArgument(0));

        // 1. Admin assigns, mechanic declines -> returns to REQUESTED unassigned
        workflowService.assignMechanic(100L, 2L);
        ServiceRequest declined = workflowService.declineJob(100L, 2L, "Out of zone");
        assertEquals("REQUESTED", declined.getStatus());
        assertNull(declined.getMechanic());
        assertEquals("Out of zone", declined.getDeclineReason());

        // 2. Re-assign & accept -> PICKUP_SCHEDULED (no OTP until video is verified)
        workflowService.assignMechanic(100L, 2L);
        ServiceRequest pickupScheduled = workflowService.acceptJob(100L, 2L);
        assertEquals("PICKUP_SCHEDULED", pickupScheduled.getStatus());
        assertNotNull(pickupScheduled.getMechanicAcceptedAt());
        verify(pickupOtpService, never()).generateAndSendOtp(any(), eq(PickupOtp.OtpType.PICKUP), any(), any(), any());

        // Cannot inspect or verify Pickup OTP before VIDEO_VERIFIED
        assertThrows(InvalidTransitionException.class, () -> workflowService.startInspectionAfterPickup(100L, 2L));
        assertThrows(InvalidTransitionException.class, () -> workflowService.verifyPickupOtp(100L, 2L, "123456"));

        // 3. After video verified -> Verify Pickup OTP -> PICKED_UP -> INSPECTION -> ESTIMATE -> IN_PROGRESS -> OUT_FOR_DELIVERY
        request.setStatus("VIDEO_VERIFIED");
        ServiceRequest pickedUp = workflowService.verifyPickupOtp(100L, 2L, "123456");
        assertEquals("PICKED_UP", pickedUp.getStatus());
        assertNotNull(pickedUp.getPickedUpAt());

        ServiceRequest inspecting = workflowService.startInspectionAfterPickup(100L, 2L);
        assertEquals("INSPECTION", inspecting.getStatus());

        SendEstimateRequest est = new SendEstimateRequest();
        est.setEstimateAmount(1800.0);
        workflowService.sendEstimate(100L, 2L, est);
        workflowService.decideEstimate(100L, 1L, true);
        workflowService.startRepairWork(100L, 2L);

        ServiceRequest outForDelivery = workflowService.completeJob(100L, 2L, null);
        assertEquals("OUT_FOR_DELIVERY", outForDelivery.getStatus());
        verify(paymentService).lockBillOnCompletion(any(ServiceRequest.class));
        verify(pickupOtpService, never()).generateAndSendOtp(any(), eq(PickupOtp.OtpType.DELIVERY), any(), any(), any());

        // 4. After delivery video verified -> Verify Delivery OTP at address -> DELIVERED
        request.setStatus("VIDEO_VERIFIED");
        ServiceRequest delivered = workflowService.verifyDeliveryOtp(100L, 2L, "654321");
        assertEquals("DELIVERED", delivered.getStatus());
        assertNotNull(delivered.getDeliveredAt());

        // Closing DELIVERED job is blocked until payment is PAID
        when(paymentService.isRequestPaid(any(ServiceRequest.class))).thenReturn(false);
        assertThrows(InvalidTransitionException.class,
                () -> workflowService.closeDeliveredJob(100L, com.carlofy.backend.security.CustomUserDetails.create(customer)));

        // Once PAID, closing succeeds
        when(paymentService.isRequestPaid(any(ServiceRequest.class))).thenReturn(true);
        ServiceRequest closed = workflowService.closeDeliveredJob(
                100L, com.carlofy.backend.security.CustomUserDetails.create(customer));
        assertEquals("CLOSED", closed.getStatus());
    }
}
