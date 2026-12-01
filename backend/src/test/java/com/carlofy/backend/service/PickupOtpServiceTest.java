package com.carlofy.backend.service;

import com.carlofy.backend.dto.PickupOtpDtos;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ForbiddenException;
import com.carlofy.backend.model.Car;
import com.carlofy.backend.model.PickupOtp;
import com.carlofy.backend.model.ServiceRequest;
import com.carlofy.backend.model.User;
import com.carlofy.backend.notification.OtpNotificationDispatcher;
import com.carlofy.backend.notification.OtpNotificationPayload;
import com.carlofy.backend.repository.OtpAuditLogRepository;
import com.carlofy.backend.repository.PickupOtpRepository;
import com.carlofy.backend.repository.ServiceRepository;
import com.carlofy.backend.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PickupOtpServiceTest {

    @Mock private PickupOtpRepository pickupOtpRepository;
    @Mock private OtpAuditLogRepository auditLogRepository;
    @Mock private ServiceRepository serviceRepository;
    @Mock private UserRepository userRepository;
    @Mock private OtpNotificationDispatcher notificationDispatcher;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
    private final OtpCryptoHelper cryptoHelper = new OtpCryptoHelper("test-secret-for-carlofy-otp-12345");
    private PickupOtpService otpService;

    private User owner;
    private User mechanic;
    private ServiceRequest pickupRequest;

    @BeforeEach
    void setUp() {
        otpService = new PickupOtpService(
                pickupOtpRepository, auditLogRepository, serviceRepository, userRepository,
                passwordEncoder, cryptoHelper, notificationDispatcher);

        owner = User.builder().id(1L).name("Owner").email("o@test.com").phone("9999999999").role(User.Role.CUSTOMER).build();
        mechanic = User.builder().id(2L).name("Mech").email("m@test.com").phone("8888888888").role(User.Role.MECHANIC).build();
        Car car = Car.builder().id(10L).brand("Honda").model("City").number("KA01AB1234").user(owner).build();
        pickupRequest = ServiceRequest.builder()
                .id(55L)
                .user(owner)
                .mechanic(mechanic)
                .car(car)
                .pickupRequired(true)
                .dropoffType("PICKUP_DELIVERY")
                .status("PICKUP_SCHEDULED")
                .bookingDate(LocalDate.now())
                .bookingTime("10:00 AM")
                .build();
    }

    @Test
    void generatesHashedOtpAllowsOwnerViewAndLocksAfterFiveWrongAttempts() {
        when(pickupOtpRepository.findByServiceRequestIdAndTypeAndVerifiedFalseAndInvalidatedFalse(55L, PickupOtp.OtpType.PICKUP))
                .thenReturn(List.of());
        when(pickupOtpRepository.save(any(PickupOtp.class))).thenAnswer(inv -> {
            PickupOtp p = inv.getArgument(0);
            if (p.getId() == null) p.setId(500L);
            return p;
        });
        when(notificationDispatcher.dispatchOtp(any(), any(OtpNotificationPayload.class))).thenReturn("EMAIL");

        PickupOtp created = otpService.generateAndSendOtp(pickupRequest, PickupOtp.OtpType.PICKUP, 2L, "MECHANIC", "Test");
        ArgumentCaptor<OtpNotificationPayload> cap = ArgumentCaptor.forClass(OtpNotificationPayload.class);
        verify(notificationDispatcher).dispatchOtp(eq(owner), cap.capture());
        String plainOtp = cap.getValue().getPlainOtp();

        assertEquals(6, plainOtp.length());
        assertNotEquals(plainOtp, created.getOtpHash());
        assertTrue(passwordEncoder.matches(plainOtp, created.getOtpHash()));

        // Owner can view plain OTP; non-owner gets ForbiddenException
        pickupRequest.setStatus("VIDEO_VERIFIED");
        when(serviceRepository.findById(55L)).thenReturn(Optional.of(pickupRequest));
        when(pickupOtpRepository.findTopByServiceRequestIdAndTypeAndInvalidatedFalseOrderByCreatedAtDescIdDesc(55L, PickupOtp.OtpType.PICKUP))
                .thenReturn(Optional.of(created));

        PickupOtpDtos.CustomerOtpResponse ownerResp = otpService.getOtpForCustomer(55L, 1L);
        assertEquals(plainOtp, ownerResp.getOtp());
        assertEquals("PENDING", ownerResp.getStatus());
        assertThrows(ForbiddenException.class, () -> otpService.getOtpForCustomer(55L, 999L));

        // 5 wrong attempts lock verification
        for (int i = 0; i < 5; i++) {
            assertThrows(BadRequestException.class,
                    () -> otpService.verifyOtp(pickupRequest, PickupOtp.OtpType.PICKUP, "000000", mechanic));
        }
        assertEquals(5, created.getAttempts());
        // Even the real OTP is rejected once locked
        assertThrows(BadRequestException.class,
                () -> otpService.verifyOtp(pickupRequest, PickupOtp.OtpType.PICKUP, plainOtp, mechanic));
    }

    @Test
    void enforcesCooldownOnCustomerResendAndVerifiesValidOtp() {
        String plainOtp = "654321";
        PickupOtp otp = PickupOtp.builder()
                .id(501L)
                .serviceRequest(pickupRequest)
                .type(PickupOtp.OtpType.PICKUP)
                .otpHash(passwordEncoder.encode(plainOtp))
                .customerOtpEncrypted(cryptoHelper.encrypt(plainOtp))
                .expiresAt(LocalDateTime.now().plusHours(24))
                .attempts(0)
                .maxAttempts(5)
                .verified(false)
                .invalidated(false)
                .lastSentAt(LocalDateTime.now())
                .createdAt(LocalDateTime.now())
                .build();

        pickupRequest.setStatus("VIDEO_VERIFIED");
        when(serviceRepository.findById(55L)).thenReturn(Optional.of(pickupRequest));
        when(pickupOtpRepository.findTopByServiceRequestIdAndTypeAndInvalidatedFalseOrderByCreatedAtDescIdDesc(55L, PickupOtp.OtpType.PICKUP))
                .thenReturn(Optional.of(otp));
        when(pickupOtpRepository.save(any(PickupOtp.class))).thenAnswer(inv -> inv.getArgument(0));

        // Immediate resend blocked by 60s cooldown
        assertThrows(BadRequestException.class, () -> otpService.resendOtpForCustomer(55L, 1L));

        // Valid OTP succeeds & clears encrypted copy
        PickupOtp verified = otpService.verifyOtp(pickupRequest, PickupOtp.OtpType.PICKUP, plainOtp, mechanic);
        assertTrue(verified.getVerified());
        assertNull(verified.getCustomerOtpEncrypted());
        assertNotNull(verified.getVerifiedAt());
    }
}
