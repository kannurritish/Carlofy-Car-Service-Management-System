package com.carlofy.backend.service;

import com.carlofy.backend.dto.SosDtos;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ForbiddenException;
import com.carlofy.backend.exception.InvalidTransitionException;
import com.carlofy.backend.model.*;
import com.carlofy.backend.repository.*;
import com.carlofy.backend.security.CustomUserDetails;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SosServiceTest {

    @Mock private SosServiceRepository sosServiceRepository;
    @Mock private SosRequestRepository sosRequestRepository;
    @Mock private SosRequestMediaRepository mediaRepository;
    @Mock private SosStatusHistoryRepository historyRepository;
    @Mock private UserRepository userRepository;
    @Mock private CarRepository carRepository;
    @Mock private ServiceRepository serviceRepository;
    @Mock private ServiceSlotRepository slotRepository;
    @Mock private NotificationRepository notificationRepository;
    @Mock private SosPaymentService sosPaymentService;

    @InjectMocks
    private SosService sosService;

    private User customer;
    private User otherCustomer;
    private User mechanic;
    private User admin;
    private Car car;
    private SosServiceEntity tyreService;
    private CustomUserDetails customerAuth;
    private CustomUserDetails mechanicAuth;
    private CustomUserDetails adminAuth;

    @BeforeEach
    void setUp() {
        customer = User.builder().id(10L).name("Kiran").email("kiran@carlofy.com").phone("9876543210")
                .role(User.Role.CUSTOMER).status(User.UserStatus.ACTIVE).build();
        otherCustomer = User.builder().id(11L).name("Other").email("other@carlofy.com")
                .role(User.Role.CUSTOMER).status(User.UserStatus.ACTIVE).build();
        mechanic = User.builder().id(20L).name("Ravi").email("ravi@carlofy.com").phone("9111222333")
                .role(User.Role.MECHANIC).approvalStatus(User.ApprovalStatus.APPROVED)
                .availability(true).lastLatitude(12.9716).lastLongitude(77.5946)
                .status(User.UserStatus.ACTIVE).build();
        admin = User.builder().id(1L).name("Admin").email("admin@carlofy.com")
                .role(User.Role.ADMIN).status(User.UserStatus.ACTIVE).build();

        car = Car.builder().id(5L).user(customer).brand("Hyundai").model("Creta").number("KA01MM9999").build();
        tyreService = SosServiceEntity.builder().id(1L).name("Tyre Puncture").basePrice(499.0)
                .durationText("20 - 35 mins").active(true).build();

        customerAuth = CustomUserDetails.create(customer);
        mechanicAuth = CustomUserDetails.create(mechanic);
        adminAuth = CustomUserDetails.create(admin);
    }

    @Test
    void enforcesOneActiveSosRequestPerCustomerAndOwnership() {
        when(userRepository.findById(10L)).thenReturn(Optional.of(customer));
        when(sosRequestRepository.existsByCustomerIdAndStatusNotIn(eq(10L), any())).thenReturn(true);

        assertThrows(BadRequestException.class, () ->
                sosService.createCustomerSosRequest(5L, 1L, 12.97, 77.59, "MG Road", "9876543210", "10 mins", null, null, customerAuth));

        SosRequest otherSos = SosRequest.builder()
                .id(77L).customer(otherCustomer).vehicle(car).sosService(tyreService)
                .status(SosStatus.SOS_REQUESTED).addressText("Indiranagar").contactPhone("9000000000").build();
        when(sosRequestRepository.findById(77L)).thenReturn(Optional.of(otherSos));

        assertThrows(ForbiddenException.class, () -> sosService.getCustomerRequestById(77L, customerAuth));
    }

    @Test
    void blocksCancelOnceMechanicIsOnTheWayOrBeyond() {
        SosRequest onTheWay = SosRequest.builder()
                .id(80L).customer(customer).vehicle(car).sosService(tyreService)
                .status(SosStatus.ON_THE_WAY).addressText("HSR Layout").contactPhone("9876543210").build();
        when(sosRequestRepository.findById(80L)).thenReturn(Optional.of(onTheWay));

        assertThrows(InvalidTransitionException.class, () ->
                sosService.cancelCustomerRequest(80L, "No longer needed", customerAuth));
    }

    @Test
    void validatesMechanicTransitionsDeclineWithReasonAndAutoTimeoutReturn() {
        SosRequest sos = SosRequest.builder()
                .id(85L).customer(customer).vehicle(car).sosService(tyreService)
                .assignedMechanic(mechanic).assignedAt(LocalDateTime.now())
                .status(SosStatus.ASSIGNED).addressText("Koramangala").contactPhone("9876543210").build();

        when(sosRequestRepository.findById(85L)).thenReturn(Optional.of(sos));
        when(mediaRepository.findBySosRequestIdOrderByCreatedAtAsc(85L)).thenReturn(List.of());
        when(historyRepository.findBySosRequestIdOrderByChangedAtAsc(85L)).thenReturn(List.of());
        when(sosRequestRepository.save(any(SosRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        // Cannot jump directly from ASSIGNED to COMPLETED
        SosDtos.StatusUpdateRequest badStep = new SosDtos.StatusUpdateRequest("COMPLETED", null, null, null, null, null);
        assertThrows(InvalidTransitionException.class, () -> sosService.updateMechanicStatus(85L, badStep, mechanicAuth));

        // Decline requires non-blank reason
        assertThrows(BadRequestException.class, () -> sosService.declineMechanicJob(85L, " ", mechanicAuth));

        // Valid decline returns to SOS_REQUESTED unassigned
        SosDtos.SosRequestDto declined = sosService.declineMechanicJob(85L, "Busy on another breakdown", mechanicAuth);
        assertEquals("SOS_REQUESTED", declined.getStatus());
        assertNull(declined.getAssignedMechanicId());

        // Expired assigned job auto-returns to SOS_REQUESTED
        SosRequest expired = SosRequest.builder()
                .id(86L).customer(customer).vehicle(car).sosService(tyreService)
                .assignedMechanic(mechanic).assignedAt(LocalDateTime.now().minusMinutes(10))
                .status(SosStatus.ASSIGNED).addressText("Whitefield").contactPhone("9876543210").build();
        when(sosRequestRepository.findExpiredAssignedRequests(any())).thenReturn(List.of(expired));
        when(userRepository.findByRole(User.Role.ADMIN)).thenReturn(List.of(admin));

        sosService.autoReturnExpiredAssignments();
        assertEquals(SosStatus.SOS_REQUESTED, expired.getStatus());
        assertNull(expired.getAssignedMechanic());
    }

    @Test
    void masksCustomerLocationAndPhoneFromMechanicOnceClosed() {
        SosRequest closed = SosRequest.builder()
                .id(90L).customer(customer).vehicle(car).sosService(tyreService)
                .assignedMechanic(mechanic).status(SosStatus.CLOSED)
                .latitude(12.9716).longitude(77.5946).addressText("MG Road").contactPhone("9876543210").build();
        when(sosRequestRepository.findById(90L)).thenReturn(Optional.of(closed));
        when(mediaRepository.findBySosRequestIdOrderByCreatedAtAsc(90L)).thenReturn(List.of());
        when(historyRepository.findBySosRequestIdOrderByChangedAtAsc(90L)).thenReturn(List.of());

        SosDtos.SosRequestDto dto = sosService.getMechanicRequestById(90L, mechanicAuth);
        assertNull(dto.getContactPhone());
        assertNull(dto.getLatitude());
        assertNull(dto.getLongitude());
        assertTrue(dto.getAddressText().contains("Hidden"));
    }

    @Test
    void adminAssignsMechanicSortedByDistanceAndConvertsToNormalServiceRequest() {
        User closeMech = User.builder().id(21L).name("Near Mech").role(User.Role.MECHANIC)
                .approvalStatus(User.ApprovalStatus.APPROVED).availability(true)
                .lastLatitude(12.9720).lastLongitude(77.5950).status(User.UserStatus.ACTIVE).build();
        User farMech = User.builder().id(22L).name("Far Mech").role(User.Role.MECHANIC)
                .approvalStatus(User.ApprovalStatus.APPROVED).availability(true)
                .lastLatitude(13.1000).lastLongitude(77.7000).status(User.UserStatus.ACTIVE).build();

        SosRequest pending = SosRequest.builder()
                .id(95L).customer(customer).vehicle(car).sosService(tyreService)
                .status(SosStatus.SOS_REQUESTED).latitude(12.9716).longitude(77.5946)
                .addressText("Brigade Road").contactPhone("9876543210").createdAt(LocalDateTime.now().minusMinutes(7)).build();

        when(sosRequestRepository.findAllByOrderByCreatedAtAsc()).thenReturn(List.of(pending));
        when(sosRequestRepository.findById(95L)).thenReturn(Optional.of(pending));
        when(userRepository.findByRole(User.Role.MECHANIC))
                .thenReturn(List.of(farMech, closeMech));
        when(mediaRepository.findBySosRequestIdOrderByCreatedAtAsc(95L)).thenReturn(List.of());
        when(historyRepository.findBySosRequestIdOrderByChangedAtAsc(95L)).thenReturn(List.of());

        SosDtos.AdminSosDashboardResponse dash = sosService.getAdminDashboard(95L);
        assertEquals(2, dash.getAvailableMechanics().size());
        assertEquals("Near Mech", dash.getAvailableMechanics().get(0).getName());
        assertTrue(dash.getRequests().get(0).getUnassignedOverdue());

        when(userRepository.findById(1L)).thenReturn(Optional.of(admin));
        when(slotRepository.findAllByOrderByStartTimeAsc()).thenReturn(List.of());
        when(serviceRepository.save(any(ServiceRequest.class))).thenAnswer(inv -> {
            ServiceRequest sr = inv.getArgument(0);
            sr.setId(555L);
            return sr;
        });
        when(sosRequestRepository.save(any(SosRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        SosDtos.ConvertToServiceResponse conv = sosService.convertToNormalServiceRequest(95L, adminAuth);
        assertEquals(555L, conv.getConvertedServiceRequestId());
        assertEquals("CLOSED", conv.getSosRequest().getStatus());
        assertTrue(conv.getSosRequest().getNeedsGarage());
    }

    @Test
    void adminDashboardTreatsNullAvailabilityAsAvailableAndIncludesNonSelectableMechanics() {
        User nullAvailMech = User.builder().id(31L).name("Null Avail").role(User.Role.MECHANIC)
                .approvalStatus(User.ApprovalStatus.APPROVED).availability(null)
                .status(User.UserStatus.ACTIVE).build();
        User unavailableMech = User.builder().id(32L).name("Busy Mech").role(User.Role.MECHANIC)
                .approvalStatus(User.ApprovalStatus.APPROVED).availability(false)
                .status(User.UserStatus.ACTIVE).build();
        User pendingMech = User.builder().id(33L).name("Pending Mech").role(User.Role.MECHANIC)
                .approvalStatus(User.ApprovalStatus.PENDING).availability(true)
                .status(User.UserStatus.ACTIVE).build();

        when(sosRequestRepository.findAllByOrderByCreatedAtAsc()).thenReturn(List.of());
        when(userRepository.findByRole(User.Role.MECHANIC))
                .thenReturn(List.of(pendingMech, unavailableMech, nullAvailMech));

        SosDtos.AdminSosDashboardResponse dash = sosService.getAdminDashboard(null);
        assertEquals(3, dash.getAvailableMechanics().size());
        // Selectable mechanics sorted first
        assertEquals("Null Avail", dash.getAvailableMechanics().get(0).getName());
        assertTrue(dash.getAvailableMechanics().get(0).getSelectable());
        assertNull(dash.getAvailableMechanics().get(0).getReasonLabel());

        SosDtos.AssignMechanicOptionDto unavailDto = dash.getAvailableMechanics().stream()
                .filter(m -> m.getId().equals(32L)).findFirst().orElseThrow();
        assertFalse(unavailDto.getSelectable());
        assertEquals("UNAVAILABLE", unavailDto.getReasonLabel());

        SosDtos.AssignMechanicOptionDto pendingDto = dash.getAvailableMechanics().stream()
                .filter(m -> m.getId().equals(33L)).findFirst().orElseThrow();
        assertFalse(pendingDto.getSelectable());
        assertEquals("PENDING", pendingDto.getReasonLabel());
    }

    @Test
    void adminOverrideAllowsAssigningUnavailableApprovedMechanicWithAuditNote() {
        User unavailableMech = User.builder().id(41L).name("Off Duty").role(User.Role.MECHANIC)
                .approvalStatus(User.ApprovalStatus.APPROVED).availability(false)
                .status(User.UserStatus.ACTIVE).build();
        SosRequest pending = SosRequest.builder()
                .id(99L).customer(customer).vehicle(car).sosService(tyreService)
                .status(SosStatus.SOS_REQUESTED).addressText("MG Road").contactPhone("9876543210")
                .createdAt(LocalDateTime.now()).build();

        when(sosRequestRepository.findById(99L)).thenReturn(Optional.of(pending));
        when(userRepository.findById(41L)).thenReturn(Optional.of(unavailableMech));
        when(userRepository.findById(1L)).thenReturn(Optional.of(admin));
        when(sosRequestRepository.save(any(SosRequest.class))).thenAnswer(inv -> inv.getArgument(0));
        when(mediaRepository.findBySosRequestIdOrderByCreatedAtAsc(99L)).thenReturn(List.of());
        when(historyRepository.findBySosRequestIdOrderByChangedAtAsc(99L)).thenReturn(List.of());

        assertThrows(BadRequestException.class,
                () -> sosService.assignMechanicAdmin(99L, 41L, 15, false, adminAuth));

        SosDtos.SosRequestDto assigned = sosService.assignMechanicAdmin(99L, 41L, 15, true, adminAuth);
        assertEquals("ASSIGNED", assigned.getStatus());
        assertEquals(41L, assigned.getAssignedMechanicId());
        verify(historyRepository).save(argThat(h -> h.getNote() != null && h.getNote().contains("ADMIN OVERRIDE")));
    }
}
