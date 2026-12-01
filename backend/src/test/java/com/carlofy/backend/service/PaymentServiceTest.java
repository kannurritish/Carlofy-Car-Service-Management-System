package com.carlofy.backend.service;

import com.carlofy.backend.dto.PaymentDtos;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ForbiddenException;
import com.carlofy.backend.model.*;
import com.carlofy.backend.notification.InAppPaymentLinkSender;
import com.carlofy.backend.notification.PaymentLinkSender;
import com.carlofy.backend.repository.*;
import com.carlofy.backend.security.CustomUserDetails;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.invocation.InvocationOnMock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.stubbing.Answer;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PaymentServiceTest {

    @Mock private PaymentRepository paymentRepository;
    @Mock private PaymentSettingsRepository settingsRepository;
    @Mock private ServiceRepository serviceRepository;
    @Mock private UserRepository userRepository;
    @Mock private NotificationRepository notificationRepository;
    @Mock private JobUpdateRepository jobUpdateRepository;

    @Spy
    private List<PaymentLinkSender> paymentLinkSenders = new ArrayList<>();

    @InjectMocks
    private PaymentService paymentService;

    private User customer;
    private User mechanic;
    private User otherMechanic;
    private User admin;
    private ServiceRequest request;

    @BeforeEach
    void setUp() {
        customer = User.builder().id(1L).name("Cust").email("c@t.com").phone("9000000001").role(User.Role.CUSTOMER).build();
        mechanic = User.builder().id(2L).name("Mech").email("m@t.com").phone("9000000002").role(User.Role.MECHANIC).build();
        otherMechanic = User.builder().id(9L).name("Other").email("o@t.com").phone("9000000009").role(User.Role.MECHANIC).build();
        admin = User.builder().id(3L).name("Admin").email("a@t.com").phone("9000000003").role(User.Role.ADMIN).build();

        Car car = Car.builder().id(10L).brand("Maruti").model("Swift").number("KA01AB1234").user(customer).build();
        ServiceRequestItem item = ServiceRequestItem.builder()
                .id(1L)
                .servicePackage(ServicePackage.builder().id(1L).name("Standard Service").build())
                .quantity(1)
                .priceAtBooking(3999.0)
                .build();

        request = ServiceRequest.builder()
                .id(77L)
                .user(customer)
                .mechanic(mechanic)
                .car(car)
                .serviceType("Standard Service")
                .status("DELIVERED")
                .pickupRequired(true)
                .deliveredAt(LocalDateTime.now().minusHours(25))
                .bookingDate(LocalDate.now())
                .bookingTime("10:00 AM")
                .estimateAmount(4500.0)
                .estimateStatus(ServiceRequest.EstimateStatus.APPROVED)
                .items(List.of(item))
                .build();

        paymentLinkSenders.clear();
        paymentLinkSenders.add(new InAppPaymentLinkSender(notificationRepository));
    }

    @Test
    void fullCheckoutFlowRequestClaimConfirmAndRejectsDuplicateUtr() {
        PaymentSettings settings = PaymentSettings.builder()
                .id(1L).garageUpiId("garage@okicici").garageName("Carlofy Test").build();
        when(settingsRepository.findTopByOrderByIdAsc()).thenReturn(Optional.of(settings));
        when(serviceRepository.findById(77L)).thenReturn(Optional.of(request));
        when(serviceRepository.save(any(ServiceRequest.class)))
                .thenAnswer((Answer<ServiceRequest>) (InvocationOnMock inv) -> inv.getArgument(0, ServiceRequest.class));

        Payment[] storedPayment = new Payment[1];
        when(paymentRepository.findTopByServiceRequestIdOrderByCreatedAtDescIdDesc(77L))
                .thenAnswer((Answer<Optional<Payment>>) (InvocationOnMock inv) -> Optional.ofNullable(storedPayment[0]));
        when(paymentRepository.save(any(Payment.class)))
                .thenAnswer((Answer<Payment>) (InvocationOnMock inv) -> {
                    Payment p = inv.getArgument(0, Payment.class);
                    if (p.getId() == null) {
                        p.setId(800L);
                    }
                    storedPayment[0] = p;
                    return p;
                });

        // Read-only bill strips garage UPI from customer; checkout payment-info exposes locked server amount + garage UPI only to owning customer
        CustomUserDetails custDetails = CustomUserDetails.create(customer);
        PaymentDtos.BillResponseDto customerBill = paymentService.getBill(77L, custDetails);
        assertEquals(4500.0, customerBill.getFinalAmount());
        assertNull(customerBill.getGarageUpiId());
        assertNull(customerBill.getGarageName());

        User otherCustomer = User.builder().id(99L).name("OtherCust").email("oc@t.com").role(User.Role.CUSTOMER).build();
        CustomUserDetails otherCustDetails = CustomUserDetails.create(otherCustomer);
        assertThrows(ForbiddenException.class, () -> paymentService.getCustomerPaymentInfo(77L, otherCustDetails));

        PaymentDtos.BillResponseDto checkoutInfo = paymentService.getCustomerPaymentInfo(77L, custDetails);
        assertEquals(4500.0, checkoutInfo.getFinalAmount());
        assertEquals("garage@okicici", checkoutInfo.getGarageUpiId());
        assertEquals("Carlofy Test", checkoutInfo.getGarageName());

        // Overdue alert check on DELIVERED > 24h & unpaid
        assertTrue(paymentService.isDeliveredPaymentOverdue(request));

        // Non-assigned mechanic forbidden from requestPayment & confirmPayment
        CustomUserDetails wrongMech = CustomUserDetails.create(otherMechanic);
        assertThrows(ForbiddenException.class, () -> paymentService.getBill(77L, wrongMech));
        when(userRepository.findById(9L)).thenReturn(Optional.of(otherMechanic));
        assertThrows(ForbiddenException.class, () -> paymentService.requestPayment(77L, wrongMech));
        assertThrows(ForbiddenException.class, () -> paymentService.confirmPayment(77L, wrongMech, null));

        // Assigned mechanic requests payment -> status becomes REQUESTED & notifies customer
        CustomUserDetails mechDetails = CustomUserDetails.create(mechanic);
        when(userRepository.findById(2L)).thenReturn(Optional.of(mechanic));
        PaymentDtos.SendPaymentLinkResponse linkRes = paymentService.requestPayment(77L, mechDetails);
        assertEquals(77L, linkRes.getRequestId());
        assertEquals(List.of("IN_APP"), linkRes.getChannelsNotified());
        assertEquals("REQUESTED", request.getPaymentStatus());
        assertEquals(Payment.PaymentStatus.REQUESTED, storedPayment[0].getStatus());
        assertNotNull(storedPayment[0].getRequestedAt());
        verify(notificationRepository).save(argThat(n -> n.getMessage().contains("Payment requested for SR-77")));

        // Customer tries duplicate UTR on claim -> rejected
        when(paymentRepository.existsByUpiReferenceIgnoreCaseAndServiceRequestIdNot("UTR99887766", 77L)).thenReturn(true);
        PaymentDtos.PaymentClaimRequest dupClaim = new PaymentDtos.PaymentClaimRequest();
        dupClaim.setMethod("BHIM");
        dupClaim.setUpiReference("UTR99887766");
        assertThrows(BadRequestException.class, () -> paymentService.claimPayment(77L, custDetails, dupClaim));
        assertThrows(ForbiddenException.class, () -> paymentService.claimPayment(77L, otherCustDetails, dupClaim));

        // Customer submits payment claim -> AWAITING_CONFIRMATION (never PAID!)
        when(paymentRepository.existsByUpiReferenceIgnoreCaseAndServiceRequestIdNot("432198765432", 77L)).thenReturn(false);
        PaymentDtos.PaymentClaimRequest validClaim = new PaymentDtos.PaymentClaimRequest();
        validClaim.setMethod("PHONEPE");
        validClaim.setUpiReference("432198765432");
        PaymentDtos.PaymentSummaryDto claimed = paymentService.claimPayment(77L, custDetails, validClaim);
        assertEquals("AWAITING_CONFIRMATION", claimed.getStatus());
        assertEquals("PHONEPE", claimed.getMethod());
        assertEquals("432198765432", claimed.getUpiReference());
        assertEquals("AWAITING_CONFIRMATION", request.getPaymentStatus());
        assertNotNull(storedPayment[0].getPaidClaimedAt());

        // Awaiting confirmation overdue flag triggers when claimed time is past threshold
        storedPayment[0].setPaidClaimedAt(LocalDateTime.now().minusHours(5));
        assertTrue(paymentService.isAwaitingConfirmationOverdue(storedPayment[0]));

        // Invalid UTR format on mechanic confirm is rejected
        PaymentDtos.ConfirmPaymentRequest badFormatConfirm = new PaymentDtos.ConfirmPaymentRequest();
        badFormatConfirm.setMethod("GPAY");
        badFormatConfirm.setUpiReference("INVALID_UTR");
        assertThrows(BadRequestException.class, () -> paymentService.confirmPayment(77L, mechDetails, badFormatConfirm));

        // Duplicate UTR on mechanic confirm is rejected
        when(paymentRepository.existsByUpiReferenceIgnoreCaseAndIdNot("998877665544", 800L)).thenReturn(true);
        PaymentDtos.ConfirmPaymentRequest dupUtrConfirm = new PaymentDtos.ConfirmPaymentRequest();
        dupUtrConfirm.setMethod("GPAY");
        dupUtrConfirm.setUpiReference("998877665544");
        assertThrows(BadRequestException.class, () -> paymentService.confirmPayment(77L, mechDetails, dupUtrConfirm));

        // Assigned mechanic confirms claimed payment -> PAID & status becomes CLOSED
        when(paymentRepository.existsByUpiReferenceIgnoreCaseAndIdNot("432198765432", 800L)).thenReturn(false);
        PaymentDtos.PaymentSummaryDto confirmed = paymentService.confirmPayment(77L, mechDetails, null);

        assertEquals("PAID", confirmed.getStatus());
        assertEquals("PHONEPE", confirmed.getMethod());
        assertEquals("432198765432", confirmed.getUpiReference());
        assertEquals("Mech", confirmed.getConfirmedByName());
        assertEquals("PAID", request.getPaymentStatus());
        assertEquals("CLOSED", request.getStatus());
        assertFalse(paymentService.isDeliveredPaymentOverdue(request));
        verify(notificationRepository).save(argThat(n -> n.getMessage().startsWith("Payment received")));
    }

    @Test
    void adminCanConfirmCashOrUpiWhenNoMechanicAssigned() {
        ServiceRequest unassignedDropoff = ServiceRequest.builder()
                .id(16L)
                .user(customer)
                .mechanic(null)
                .car(request.getCar())
                .serviceType("Car Wash")
                .status("COMPLETED")
                .pickupRequired(false)
                .bookingDate(LocalDate.now())
                .bookingTime("03:00 PM")
                .finalAmount(525.0)
                .items(List.of(ServiceRequestItem.builder().quantity(1).priceAtBooking(525.0).build()))
                .build();

        when(serviceRepository.findById(16L)).thenReturn(Optional.of(unassignedDropoff));
        when(userRepository.findById(3L)).thenReturn(Optional.of(admin));
        when(serviceRepository.save(any(ServiceRequest.class)))
                .thenAnswer((Answer<ServiceRequest>) (InvocationOnMock inv) -> inv.getArgument(0, ServiceRequest.class));
        when(paymentRepository.findTopByServiceRequestIdOrderByCreatedAtDescIdDesc(16L)).thenReturn(Optional.empty());
        when(paymentRepository.save(any(Payment.class)))
                .thenAnswer((Answer<Payment>) (InvocationOnMock inv) -> inv.getArgument(0, Payment.class));

        CustomUserDetails adminDetails = CustomUserDetails.create(admin);
        PaymentDtos.ConfirmPaymentRequest req = new PaymentDtos.ConfirmPaymentRequest();
        req.setMethod("CASH");
        req.setUpiReference("SHOULD_BE_CLEARED");

        PaymentDtos.PaymentSummaryDto confirmed = paymentService.confirmPayment(16L, adminDetails, req);

        assertEquals("PAID", confirmed.getStatus());
        assertEquals("CASH", confirmed.getMethod());
        assertNull(confirmed.getUpiReference());
        assertEquals("CLOSED", unassignedDropoff.getStatus());
        ArgumentCaptor<JobUpdate> updateCaptor = ArgumentCaptor.forClass(JobUpdate.class);
        verify(jobUpdateRepository).save(updateCaptor.capture());
        assertEquals(admin, updateCaptor.getValue().getMechanic());
    }

    @Test
    void confirmUpiWithoutUtrIsRejectedAndDoesNotCloseRequest() {
        ServiceRequest completed = ServiceRequest.builder()
                .id(88L)
                .user(customer)
                .mechanic(mechanic)
                .car(request.getCar())
                .serviceType("AC Service")
                .status("COMPLETED")
                .pickupRequired(false)
                .bookingDate(LocalDate.now())
                .bookingTime("11:00 AM")
                .finalAmount(1200.0)
                .items(List.of(ServiceRequestItem.builder().quantity(1).priceAtBooking(1200.0).build()))
                .build();

        when(serviceRepository.findById(88L)).thenReturn(Optional.of(completed));
        when(userRepository.findById(3L)).thenReturn(Optional.of(admin));
        when(paymentRepository.findTopByServiceRequestIdOrderByCreatedAtDescIdDesc(88L)).thenReturn(Optional.empty());
        when(paymentRepository.save(any(Payment.class)))
                .thenAnswer((Answer<Payment>) (InvocationOnMock inv) -> {
                    Payment p = inv.getArgument(0, Payment.class);
                    if (p.getId() == null) p.setId(880L);
                    return p;
                });

        CustomUserDetails adminDetails = CustomUserDetails.create(admin);
        PaymentDtos.ConfirmPaymentRequest missingUtr = new PaymentDtos.ConfirmPaymentRequest();
        missingUtr.setMethod("PHONEPE");
        missingUtr.setUpiReference("   ");

        assertThrows(BadRequestException.class, () -> paymentService.confirmPayment(88L, adminDetails, missingUtr));
        assertEquals("COMPLETED", completed.getStatus());
    }
}
