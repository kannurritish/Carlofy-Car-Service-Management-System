package com.carlofy.backend.service;

import com.carlofy.backend.dto.RescheduleDtos;
import com.carlofy.backend.dto.ServicePackageViewDto;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ForbiddenException;
import com.carlofy.backend.model.*;
import com.carlofy.backend.repository.*;
import com.carlofy.backend.security.CustomUserDetails;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CustomerRescheduleRebookServiceTest {

    @Mock private ServiceRepository serviceRepository;
    @Mock private RescheduleHistoryRepository rescheduleHistoryRepository;
    @Mock private AddressRepository addressRepository;
    @Mock private ServiceSlotRepository slotRepository;
    @Mock private SlotService slotService;
    @Mock private PickupOtpRepository pickupOtpRepository;
    @Mock private PickupOtpService pickupOtpService;
    @Mock private PaymentService paymentService;
    @Mock private LogisticsRepository logisticsRepository;
    @Mock private ServiceCatalogService catalogService;
    @Mock private NotificationRepository notificationRepository;
    @Mock private UserRepository userRepository;
    @Mock private JobUpdateRepository jobUpdateRepository;

    @InjectMocks
    private CustomerRescheduleRebookService service;

    private User customer;
    private User otherCustomer;
    private User mechanic;
    private User admin;
    private Car car;
    private ServiceSlot slot1;
    private ServiceSlot slot2;
    private CustomUserDetails customerPrincipal;

    @BeforeEach
    void setUp() {
        customer = User.builder()
                .id(10L).name("Arjun").email("arjun@carlofy.com").phone("9876543210")
                .role(User.Role.CUSTOMER).status(User.UserStatus.ACTIVE).build();
        otherCustomer = User.builder()
                .id(99L).name("Stranger").email("stranger@carlofy.com")
                .role(User.Role.CUSTOMER).status(User.UserStatus.ACTIVE).build();
        mechanic = User.builder()
                .id(20L).name("Vikram").email("vikram@carlofy.com")
                .role(User.Role.MECHANIC).approvalStatus(User.ApprovalStatus.APPROVED)
                .status(User.UserStatus.ACTIVE).build();
        admin = User.builder()
                .id(1L).name("Admin").email("admin@carlofy.com")
                .role(User.Role.ADMIN).status(User.UserStatus.ACTIVE).build();

        car = Car.builder().id(5L).user(customer).brand("Honda").model("City").number("KA01AB1234").build();

        slot1 = ServiceSlot.builder()
                .id(1L).label("09:00 AM - 11:00 AM")
                .startTime(LocalTime.of(9, 0)).endTime(LocalTime.of(11, 0)).capacity(30).build();
        slot2 = ServiceSlot.builder()
                .id(2L).label("11:00 AM - 01:00 PM")
                .startTime(LocalTime.of(11, 0)).endTime(LocalTime.of(13, 0)).capacity(30).build();

        customerPrincipal = CustomUserDetails.create(customer);
    }

    @Test
    void enforcesOwnershipOnRescheduleAndRebook() {
        ServiceRequest sr = ServiceRequest.builder()
                .id(100L).user(otherCustomer).car(car).status("REQUESTED")
                .slotDate(LocalDate.now().plusDays(2)).slot(slot1).build();
        when(serviceRepository.findById(100L)).thenReturn(Optional.of(sr));

        assertThrows(ForbiddenException.class,
                () -> service.getRescheduleOptions(100L, null, customerPrincipal));
        assertThrows(ForbiddenException.class,
                () -> service.getRebookDraft(100L, customerPrincipal));
    }

    @Test
    void blocksRescheduleWhenStatusNotAllowedOrOtpVerifiedOrLimitReachedOrTooClose() {
        LocalDate future = LocalDate.now().plusDays(3);

        ServiceRequest inProgress = ServiceRequest.builder()
                .id(101L).user(customer).status("IN_PROGRESS")
                .slotDate(future).slot(slot1).rescheduleCount(0).build();
        assertFalse(service.checkEligibility(inProgress, LocalDateTime.now()).allowed());

        ServiceRequest pickedUp = ServiceRequest.builder()
                .id(102L).user(customer).status("PICKUP_SCHEDULED")
                .slotDate(future).slot(slot1).rescheduleCount(0).build();
        when(pickupOtpRepository.existsByServiceRequestIdAndTypeAndVerifiedTrue(102L, PickupOtp.OtpType.PICKUP))
                .thenReturn(true);
        var otpResult = service.checkEligibility(pickedUp, LocalDateTime.now());
        assertFalse(otpResult.allowed());
        assertTrue(otpResult.reason().contains("Already picked up"));

        ServiceRequest maxed = ServiceRequest.builder()
                .id(103L).user(customer).status("REQUESTED")
                .slotDate(future).slot(slot1).rescheduleCount(2).build();
        when(pickupOtpRepository.existsByServiceRequestIdAndTypeAndVerifiedTrue(103L, PickupOtp.OtpType.PICKUP))
                .thenReturn(false);
        var maxResult = service.checkEligibility(maxed, LocalDateTime.now());
        assertFalse(maxResult.allowed());
        assertTrue(maxResult.reason().contains("limit"));

        LocalDate today = LocalDate.now();
        ServiceSlot soonSlot = ServiceSlot.builder()
                .id(9L).label("09:00 AM - 11:00 AM").startTime(LocalTime.of(10, 0)).build();
        ServiceRequest tooClose = ServiceRequest.builder()
                .id(104L).user(customer).status("REQUESTED")
                .slotDate(today).slot(soonSlot).rescheduleCount(0).build();
        when(pickupOtpRepository.existsByServiceRequestIdAndTypeAndVerifiedTrue(104L, PickupOtp.OtpType.PICKUP))
                .thenReturn(false);
        var closeResult = service.checkEligibility(tooClose, LocalDateTime.of(today, LocalTime.of(9, 15)));
        assertFalse(closeResult.allowed());
        assertTrue(closeResult.reason().contains("Too close"));
    }

    @Test
    void reschedulesAssignedPickupJobResetsMechanicAcceptanceAndInvalidatesOtp() {
        LocalDate oldDate = LocalDate.now().plusDays(2);
        LocalDate newDate = LocalDate.now().plusDays(4);

        ServiceRequest sr = ServiceRequest.builder()
                .id(200L)
                .user(customer)
                .car(car)
                .mechanic(mechanic)
                .status("PICKUP_SCHEDULED")
                .mechanicAcceptedAt(LocalDateTime.now().minusHours(3))
                .pickupRequired(true)
                .slot(slot1)
                .slotDate(oldDate)
                .bookingDate(oldDate)
                .bookingTime(slot1.getLabel())
                .rescheduleCount(0)
                .build();

        when(serviceRepository.findById(200L)).thenReturn(Optional.of(sr));
        when(pickupOtpRepository.existsByServiceRequestIdAndTypeAndVerifiedTrue(200L, PickupOtp.OtpType.PICKUP))
                .thenReturn(false);
        when(slotService.reserveAndValidateSlot(2L, null, newDate, null)).thenReturn(slot2);
        when(serviceRepository.save(any(ServiceRequest.class))).thenAnswer(inv -> inv.getArgument(0));
        when(rescheduleHistoryRepository.save(any(RescheduleHistory.class))).thenAnswer(inv -> {
            RescheduleHistory h = inv.getArgument(0);
            h.setId(50L);
            return h;
        });
        when(logisticsRepository.findByServiceRequestId(200L)).thenReturn(Optional.empty());
        when(userRepository.findByRole(User.Role.ADMIN)).thenReturn(List.of(admin));
        when(rescheduleHistoryRepository.findByServiceRequestIdOrderByRescheduledAtDesc(200L)).thenReturn(List.of());

        RescheduleDtos.RescheduleRequestDto payload = RescheduleDtos.RescheduleRequestDto.builder()
                .slotDate(newDate.toString())
                .slotId(2L)
                .reason("Travel conflict")
                .build();

        RescheduleDtos.RescheduleResponseDto response = service.rescheduleRequest(200L, payload, customerPrincipal);

        assertTrue(response.isMechanicReacceptanceRequired());
        assertEquals("ASSIGNED", response.getServiceRequest().getStatus());
        assertNull(response.getServiceRequest().getMechanicAcceptedAt());
        assertEquals(1, response.getServiceRequest().getRescheduleCount());
        assertEquals(newDate, response.getServiceRequest().getSlotDate());
        assertEquals(slot2.getLabel(), response.getServiceRequest().getBookingTime());

        verify(pickupOtpService).invalidateActiveOtps(eq(200L), eq(PickupOtp.OtpType.PICKUP), eq(10L), eq("CUSTOMER"), any());
        verify(notificationRepository, atLeast(3)).save(any(Notification.class));
        verify(rescheduleHistoryRepository).save(any(RescheduleHistory.class));
    }

    @Test
    void surfacesClearErrorIfSelectedSlotIsFull() {
        LocalDate oldDate = LocalDate.now().plusDays(2);
        LocalDate newDate = LocalDate.now().plusDays(3);

        ServiceRequest sr = ServiceRequest.builder()
                .id(201L).user(customer).car(car).status("REQUESTED")
                .slot(slot1).slotDate(oldDate).bookingDate(oldDate).rescheduleCount(0).build();

        when(serviceRepository.findById(201L)).thenReturn(Optional.of(sr));
        when(pickupOtpRepository.existsByServiceRequestIdAndTypeAndVerifiedTrue(201L, PickupOtp.OtpType.PICKUP))
                .thenReturn(false);
        when(slotService.reserveAndValidateSlot(2L, null, newDate, null))
                .thenThrow(new BadRequestException("Selected slot is full (30/30 booked)."));

        RescheduleDtos.RescheduleRequestDto payload = RescheduleDtos.RescheduleRequestDto.builder()
                .slotDate(newDate.toString())
                .slotId(2L)
                .build();

        BadRequestException ex = assertThrows(BadRequestException.class,
                () -> service.rescheduleRequest(201L, payload, customerPrincipal));
        assertTrue(ex.getMessage().contains("full"));
    }

    @Test
    void rebookDraftDetectsCurrentPriceChangesInactivePackagesAndArchivedAddresses() {
        ServicePackage activePkg = ServicePackage.builder()
                .id(1L).name("Periodic Service").offerPrice(3499.0).originalPrice(4499.0).active(true).build();
        ServicePackage discontinuedPkg = ServicePackage.builder()
                .id(2L).name("Winter Care").offerPrice(999.0).originalPrice(1299.0).active(false).build();

        ServiceRequest orig = ServiceRequest.builder()
                .id(300L)
                .user(customer)
                .car(car)
                .status("CLOSED")
                .pickupRequired(true)
                .dropoffType("PICKUP_DELIVERY")
                .pickupAddressId(77L)
                .deliveryAddressId(77L)
                .items(List.of(
                        ServiceRequestItem.builder().servicePackage(activePkg).quantity(1).priceAtBooking(2999.0).build(),
                        ServiceRequestItem.builder().servicePackage(discontinuedPkg).quantity(1).priceAtBooking(999.0).build()
                ))
                .build();

        when(serviceRepository.findById(300L)).thenReturn(Optional.of(orig));
        when(catalogService.toViewDto(activePkg, car)).thenReturn(
                ServicePackageViewDto.builder().id(1L).name("Periodic Service").offerPrice(3499.0).originalPrice(4499.0).build()
        );
        when(addressRepository.findById(77L)).thenReturn(Optional.of(
                Address.builder().id(77L).user(customer).archived(true).build()
        ));

        RescheduleDtos.RebookDraftDto draft = service.getRebookDraft(300L, customerPrincipal);

        assertEquals(300L, draft.getSourceRequestId());
        assertEquals(5L, draft.getVehicleId());
        assertTrue(draft.isPickupAddressMissing());
        assertEquals(3499.0, draft.getEstimatedTotal());
        assertEquals(2, draft.getItems().size());
        assertTrue(draft.getItems().get(0).isAvailable());
        assertTrue(draft.getItems().get(0).isPriceChanged());
        assertFalse(draft.getItems().get(1).isAvailable());
        assertEquals(4, draft.getWarnings().size());
    }
}
