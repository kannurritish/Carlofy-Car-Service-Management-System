package com.carlofy.backend.service;

import com.carlofy.backend.dto.AdminUserDtos;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.model.AdminAuditLog;
import com.carlofy.backend.model.ServiceRequest;
import com.carlofy.backend.model.User;
import com.carlofy.backend.repository.*;
import com.carlofy.backend.security.CustomUserDetails;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.invocation.InvocationOnMock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.stubbing.Answer;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AdminUserServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private AdminAuditLogRepository auditLogRepository;
    @Mock private CarRepository carRepository;
    @Mock private AddressRepository addressRepository;
    @Mock private ServiceRepository serviceRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private EmailService emailService;

    @InjectMocks
    private AdminUserService adminUserService;

    private User admin;
    private User customer;
    private User mechanic;

    @BeforeEach
    void setUp() {
        admin = User.builder().id(1L).name("Main Admin").email("admin@carlofy.com").phone("9000000001")
                .role(User.Role.ADMIN).status(User.UserStatus.ACTIVE).build();
        customer = User.builder().id(2L).name("Cust").email("cust@carlofy.com").phone("9000000002")
                .role(User.Role.CUSTOMER).status(User.UserStatus.ACTIVE).build();
        mechanic = User.builder().id(3L).name("Mech").email("mech@carlofy.com").phone("9000000003")
                .role(User.Role.MECHANIC).status(User.UserStatus.ACTIVE).approvalStatus(User.ApprovalStatus.APPROVED).build();
    }

    @Test
    void enforcesSelfAndLastAdminAndActiveServiceGuards() {
        when(userRepository.findById(1L)).thenReturn(Optional.of(admin));
        when(userRepository.findById(2L)).thenReturn(Optional.of(customer));

        AdminUserDtos.BlockUserRequest blockReq = new AdminUserDtos.BlockUserRequest();
        blockReq.setReason("Policy violation");

        // Admin cannot block or delete themselves
        assertThrows(BadRequestException.class, () -> adminUserService.blockUser(1L, 1L, blockReq));
        assertThrows(BadRequestException.class, () -> adminUserService.softDeleteUser(1L, 1L));

        // Demoting self or last active admin rejected
        User secondAdmin = User.builder().id(9L).name("Second").email("a2@carlofy.com")
                .role(User.Role.ADMIN).status(User.UserStatus.ACTIVE).build();
        when(userRepository.findById(9L)).thenReturn(Optional.of(secondAdmin));
        when(userRepository.countByRoleAndStatus(User.Role.ADMIN, User.UserStatus.ACTIVE)).thenReturn(1L);
        AdminUserDtos.UpdateAdminUserRequest demoteReq = new AdminUserDtos.UpdateAdminUserRequest();
        demoteReq.setName("Second");
        demoteReq.setRole("CUSTOMER");
        assertThrows(BadRequestException.class, () -> adminUserService.updateUser(1L, 9L, demoteReq));

        // Deleting customer with open non-closed service request rejected
        ServiceRequest openSr = ServiceRequest.builder().id(50L).user(customer).status("IN_PROGRESS").build();
        when(serviceRepository.findByUser(customer)).thenReturn(List.of(openSr));
        assertThrows(BadRequestException.class, () -> adminUserService.softDeleteUser(1L, 2L));
    }

    @Test
    void blocksMechanicWithOpenJobsWarningAndInvalidatesJwtDetailsAndSoftDeletesCleanUser() {
        when(userRepository.findById(1L)).thenReturn(Optional.of(admin));
        when(userRepository.findById(3L)).thenReturn(Optional.of(mechanic));
        when(userRepository.findById(2L)).thenReturn(Optional.of(customer));
        when(userRepository.save(any(User.class)))
                .thenAnswer((Answer<User>) (InvocationOnMock inv) -> inv.getArgument(0, User.class));

        ServiceRequest openMechJob = ServiceRequest.builder().id(88L).user(customer).mechanic(mechanic)
                .serviceType("AC Service").status("IN_PROGRESS").build();
        when(serviceRepository.findByMechanicId(3L)).thenReturn(List.of(openMechJob));

        AdminUserDtos.BlockUserRequest blockReq = new AdminUserDtos.BlockUserRequest();
        blockReq.setReason("Absent without notice");
        AdminUserDtos.BlockUserResponse blockRes = adminUserService.blockUser(1L, 3L, blockReq);

        assertEquals("BLOCKED", blockRes.getUser().getStatus());
        assertEquals("Absent without notice", blockRes.getUser().getBlockedReason());
        assertNotNull(blockRes.getWarning());
        assertEquals(1, blockRes.getOpenAssignedJobs().size());

        // Blocked user fails CustomUserDetails.isEnabled() -> existing JWT stops working
        assertFalse(CustomUserDetails.create(mechanic).isEnabled());

        // Unblock restores ACTIVE + enabled
        adminUserService.unblockUser(1L, 3L);
        assertTrue(CustomUserDetails.create(mechanic).isEnabled());

        // Customer with only CLOSED requests can be soft-deleted cleanly
        ServiceRequest closedSr = ServiceRequest.builder().id(99L).user(customer).status("CLOSED").build();
        when(serviceRepository.findByUser(customer)).thenReturn(List.of(closedSr));
        adminUserService.softDeleteUser(1L, 2L);
        assertEquals(User.UserStatus.DELETED, customer.getStatus());
        assertNotNull(customer.getDeletedAt());
        assertFalse(CustomUserDetails.create(customer).isEnabled());

        verify(auditLogRepository, atLeast(3)).save(any(AdminAuditLog.class));
    }

    @Test
    void createsUserWithTempPasswordAndResetsPasswordForcingChange() {
        when(userRepository.findById(1L)).thenReturn(Optional.of(admin));
        when(userRepository.findById(2L)).thenReturn(Optional.of(customer));
        when(userRepository.existsByEmailIgnoreCase("new@carlofy.com")).thenReturn(false);
        when(userRepository.existsByPhone("9876543210")).thenReturn(false);
        when(passwordEncoder.encode(anyString())).thenReturn("encodedHash");
        when(userRepository.save(any(User.class)))
                .thenAnswer((Answer<User>) (InvocationOnMock inv) -> {
                    User u = inv.getArgument(0, User.class);
                    if (u.getId() == null) u.setId(44L);
                    return u;
                });

        AdminUserDtos.CreateAdminUserRequest createReq = new AdminUserDtos.CreateAdminUserRequest();
        createReq.setName("New Customer");
        createReq.setEmail("new@carlofy.com");
        createReq.setPhone("9876543210");
        createReq.setRole("CUSTOMER");
        createReq.setPasswordMode("TEMP_PASSWORD");

        AdminUserDtos.CreateAdminUserResponse created = adminUserService.createUser(1L, createReq);
        assertNotNull(created.getTemporaryPassword());
        assertTrue(created.getUser().getMustChangePassword());
        assertEquals("ACTIVE", created.getUser().getStatus());

        AdminUserDtos.ResetPasswordAdminResponse reset = adminUserService.resetPassword(1L, 2L, null);
        assertNotNull(reset.getTemporaryPassword());
        assertTrue(customer.getMustChangePassword());
    }
}
