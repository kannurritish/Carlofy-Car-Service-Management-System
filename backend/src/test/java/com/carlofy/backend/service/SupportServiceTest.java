package com.carlofy.backend.service;

import com.carlofy.backend.dto.SupportDtos;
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
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SupportServiceTest {

    @Mock private SupportCategoryRepository categoryRepository;
    @Mock private FaqRepository faqRepository;
    @Mock private SupportTicketRepository ticketRepository;
    @Mock private TicketMessageRepository messageRepository;
    @Mock private TicketAttachmentRepository attachmentRepository;
    @Mock private CallbackRequestRepository callbackRepository;
    @Mock private SupportSettingsRepository settingsRepository;
    @Mock private UserRepository userRepository;
    @Mock private ServiceRepository serviceRepository;
    @Mock private NotificationRepository notificationRepository;

    @InjectMocks
    private SupportService supportService;

    private User customer;
    private User otherCustomer;
    private User admin;
    private SupportCategory category;
    private CustomUserDetails customerAuth;
    private CustomUserDetails adminAuth;

    @BeforeEach
    void setUp() {
        customer = User.builder().id(10L).name("Kiran").email("kiran@carlofy.com").phone("9876543210")
                .role(User.Role.CUSTOMER).status(User.UserStatus.ACTIVE).build();
        otherCustomer = User.builder().id(11L).name("Other").email("other@carlofy.com")
                .role(User.Role.CUSTOMER).status(User.UserStatus.ACTIVE).build();
        admin = User.builder().id(1L).name("Admin").email("admin@carlofy.com")
                .role(User.Role.ADMIN).status(User.UserStatus.ACTIVE).build();
        category = SupportCategory.builder().id(1L).name("Payments").displayOrder(3).active(true).build();

        customerAuth = CustomUserDetails.create(customer);
        adminAuth = CustomUserDetails.create(admin);
    }

    @Test
    void createTicketGeneratesTicketNumberAndEnforcesRateLimitAndOwnership() {
        when(userRepository.findById(10L)).thenReturn(Optional.of(customer));
        when(ticketRepository.countByCustomerIdAndCreatedAtAfter(eq(10L), any())).thenReturn(5L);

        assertThrows(BadRequestException.class, () ->
                supportService.createCustomerTicket(1L, null, "Billing", "Need invoice", "NORMAL", null, null, customerAuth));

        when(ticketRepository.countByCustomerIdAndCreatedAtAfter(eq(10L), any())).thenReturn(0L);
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(category));
        ServiceRequest foreignSr = ServiceRequest.builder().id(99L).user(otherCustomer).serviceType("AC").build();
        when(serviceRepository.findById(99L)).thenReturn(Optional.of(foreignSr));

        assertThrows(ForbiddenException.class, () ->
                supportService.createCustomerTicket(1L, 99L, "Billing", "Need invoice", "NORMAL", null, null, customerAuth));

        when(ticketRepository.save(any(SupportTicket.class))).thenAnswer(inv -> {
            SupportTicket t = inv.getArgument(0);
            if (t.getId() == null) t.setId(42L);
            return t;
        });
        when(messageRepository.save(any(TicketMessage.class))).thenAnswer(inv -> {
            TicketMessage m = inv.getArgument(0);
            m.setId(100L);
            return m;
        });
        when(messageRepository.findByTicketIdAndIsInternalFalseOrderByCreatedAtAsc(42L)).thenReturn(List.of());
        when(attachmentRepository.findByTicketIdOrderByCreatedAtAsc(42L)).thenReturn(List.of());

        SupportDtos.TicketDetailDto created = supportService.createCustomerTicket(
                1L, null, "Billing help", "Invoice missing", "URGENT", null, null, customerAuth);
        assertEquals("TKT-1042", created.getTicket().getTicketNo());
        assertEquals("URGENT", created.getTicket().getPriority());
    }

    @Test
    void customerNeverSeesInternalNotesAndCannotReplyToClosedTicket() {
        SupportTicket ticket = SupportTicket.builder()
                .id(50L).ticketNo("TKT-1050").customer(customer).category(category)
                .subject("Test").description("Desc").priority(SupportTicket.Priority.NORMAL)
                .status(SupportTicket.Status.OPEN).unreadForCustomer(true).createdAt(LocalDateTime.now())
                .updatedAt(LocalDateTime.now()).build();

        TicketMessage publicMsg = TicketMessage.builder()
                .id(1L).ticket(ticket).sender(admin).senderRole("ADMIN").message("Public reply")
                .isInternal(false).createdAt(LocalDateTime.now()).build();

        when(ticketRepository.findById(50L)).thenReturn(Optional.of(ticket));
        when(ticketRepository.save(any(SupportTicket.class))).thenAnswer(inv -> inv.getArgument(0));
        when(messageRepository.findByTicketIdAndIsInternalFalseOrderByCreatedAtAsc(50L)).thenReturn(List.of(publicMsg));
        when(attachmentRepository.findByTicketIdOrderByCreatedAtAsc(50L)).thenReturn(List.of());

        SupportDtos.TicketDetailDto detail = supportService.getCustomerTicketDetail(50L, customerAuth);
        assertEquals(1, detail.getMessages().size());
        assertFalse(detail.getMessages().get(0).getIsInternal());
        assertFalse(detail.getTicket().getUnreadForCustomer());

        ticket.setStatus(SupportTicket.Status.CLOSED);
        assertThrows(InvalidTransitionException.class, () ->
                supportService.addCustomerReply(50L, "Hello", null, customerAuth));
    }

    @Test
    void reopenWithinSevenDaysAllowedAndAfterSevenDaysRejected() {
        SupportTicket recentResolved = SupportTicket.builder()
                .id(60L).ticketNo("TKT-1060").customer(customer).category(category)
                .subject("S").description("D").status(SupportTicket.Status.RESOLVED)
                .resolvedAt(LocalDateTime.now().minusDays(2)).createdAt(LocalDateTime.now().minusDays(3))
                .updatedAt(LocalDateTime.now().minusDays(2)).build();

        when(ticketRepository.findById(60L)).thenReturn(Optional.of(recentResolved));
        when(ticketRepository.save(any(SupportTicket.class))).thenAnswer(inv -> inv.getArgument(0));
        when(messageRepository.save(any(TicketMessage.class))).thenAnswer(inv -> inv.getArgument(0));
        when(messageRepository.findByTicketIdAndIsInternalFalseOrderByCreatedAtAsc(60L)).thenReturn(List.of());
        when(attachmentRepository.findByTicketIdOrderByCreatedAtAsc(60L)).thenReturn(List.of());

        SupportDtos.TicketDetailDto reopened = supportService.reopenCustomerTicket(60L, "Still broken", customerAuth);
        assertEquals("OPEN", reopened.getTicket().getStatus());

        SupportTicket expiredResolved = SupportTicket.builder()
                .id(61L).ticketNo("TKT-1061").customer(customer).category(category)
                .subject("S").description("D").status(SupportTicket.Status.RESOLVED)
                .resolvedAt(LocalDateTime.now().minusDays(9)).createdAt(LocalDateTime.now().minusDays(10))
                .updatedAt(LocalDateTime.now().minusDays(9)).build();
        when(ticketRepository.findById(61L)).thenReturn(Optional.of(expiredResolved));

        assertThrows(InvalidTransitionException.class, () ->
                supportService.reopenCustomerTicket(61L, "Too late", customerAuth));
    }
}
