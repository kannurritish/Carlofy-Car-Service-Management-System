package com.carlofy.backend.service;

import com.carlofy.backend.dto.SupportDtos;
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
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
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
import java.util.*;

@Service
@RequiredArgsConstructor
public class SupportService {

    private static final Path SUPPORT_UPLOAD_DIR = Paths.get("uploads", "support").toAbsolutePath().normalize();
    private static final int MAX_FILES_PER_REQUEST = 3;
    private static final long MAX_FILE_BYTES = 5L * 1024L * 1024L; // 5 MB
    private static final Set<String> ALLOWED_CONTENT_TYPES = Set.of(
            "image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif", "application/pdf"
    );
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            ".png", ".jpg", ".jpeg", ".webp", ".gif", ".pdf"
    );
    private static final int REOPEN_WINDOW_DAYS = 7;

    private final SupportCategoryRepository categoryRepository;
    private final FaqRepository faqRepository;
    private final SupportTicketRepository ticketRepository;
    private final TicketMessageRepository messageRepository;
    private final TicketAttachmentRepository attachmentRepository;
    private final CallbackRequestRepository callbackRepository;
    private final SupportSettingsRepository settingsRepository;
    private final UserRepository userRepository;
    private final ServiceRepository serviceRepository;
    private final NotificationRepository notificationRepository;

    @Autowired(required = false)
    private JavaMailSender mailSender;

    @Autowired(required = false)
    private SupabaseStorageService supabaseStorageService;

    @Value("${app.support.max-tickets-per-day:5}")
    private int maxTicketsPerDay = 5;

    @Value("${spring.mail.username:}")
    private String mailUsername = "";

    @Value("${app.sms.enabled:false}")
    private boolean smsEnabled = false;

    // ------------------------------------------------------------------
    // Shared / Public-Authenticated Help Center
    // ------------------------------------------------------------------

    @Transactional(readOnly = true)
    public List<SupportDtos.CategoryDto> listActiveCategories() {
        return categoryRepository.findByActiveTrueOrderByDisplayOrderAscIdAsc().stream()
                .map(this::toCategoryDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<SupportDtos.CategoryDto> listAllCategoriesAdmin() {
        return categoryRepository.findAllByOrderByDisplayOrderAscIdAsc().stream()
                .map(this::toCategoryDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<SupportDtos.FaqDto> searchActiveFaqs(String category, String q) {
        Long catId = null;
        if (StringUtils.hasText(category)) {
            String trimmed = category.trim();
            if (trimmed.chars().allMatch(Character::isDigit)) {
                catId = Long.parseLong(trimmed);
            } else {
                SupportCategory found = categoryRepository.findByNameIgnoreCase(trimmed).orElse(null);
                if (found == null) return List.of();
                catId = found.getId();
            }
        }
        String query = StringUtils.hasText(q) ? q.trim() : null;
        return faqRepository.searchActiveFaqs(catId, query).stream()
                .map(this::toFaqDto)
                .toList();
    }

    @Transactional
    public SupportDtos.FaqDto submitFaqFeedback(Long faqId, boolean helpful) {
        Faq faq = faqRepository.findById(faqId)
                .orElseThrow(() -> new ResourceNotFoundException("FAQ not found: " + faqId));
        if (helpful) {
            faq.setHelpfulYes((faq.getHelpfulYes() != null ? faq.getHelpfulYes() : 0) + 1);
        } else {
            faq.setHelpfulNo((faq.getHelpfulNo() != null ? faq.getHelpfulNo() : 0) + 1);
        }
        return toFaqDto(faqRepository.save(faq));
    }

    @Transactional(readOnly = true)
    public SupportDtos.SupportSettingsDto getContactSettings() {
        SupportSettings s = getOrCreateSettings();
        return toSettingsDto(s);
    }

    // ------------------------------------------------------------------
    // Customer Tickets & Callbacks
    // ------------------------------------------------------------------

    @Transactional
    public SupportDtos.TicketDetailDto createCustomerTicket(
            Long categoryId,
            Long serviceRequestId,
            String subject,
            String description,
            String priorityStr,
            String contactPhone,
            List<MultipartFile> files,
            CustomUserDetails currentUser) {
        User customer = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));

        long recentCount = ticketRepository.countByCustomerIdAndCreatedAtAfter(
                customer.getId(), LocalDateTime.now().minusDays(1));
        if (recentCount >= Math.max(1, maxTicketsPerDay)) {
            throw new BadRequestException("Daily ticket limit reached (" + maxTicketsPerDay + " tickets per 24 hours).");
        }

        if (categoryId == null) {
            throw new BadRequestException("Category is required.");
        }
        SupportCategory category = categoryRepository.findById(categoryId)
                .orElseThrow(() -> new ResourceNotFoundException("Support category not found: " + categoryId));
        if (!Boolean.TRUE.equals(category.getActive())) {
            throw new BadRequestException("Selected support category is inactive.");
        }

        if (!StringUtils.hasText(subject)) {
            throw new BadRequestException("Subject is required.");
        }
        if (!StringUtils.hasText(description)) {
            throw new BadRequestException("Description is required.");
        }

        ServiceRequest linkedSr = null;
        if (serviceRequestId != null) {
            linkedSr = serviceRepository.findById(serviceRequestId)
                    .orElseThrow(() -> new ResourceNotFoundException("Service request not found: " + serviceRequestId));
            if (linkedSr.getUser() == null || !linkedSr.getUser().getId().equals(customer.getId())) {
                throw new ForbiddenException("You can only link your own service requests.");
            }
        }

        SupportTicket.Priority priority = parsePriority(priorityStr);
        validateFiles(files);

        LocalDateTime now = LocalDateTime.now();
        SupportTicket ticket = ticketRepository.save(SupportTicket.builder()
                .ticketNo("TKT-TEMP-" + UUID.randomUUID().toString().substring(0, 8))
                .customer(customer)
                .category(category)
                .serviceRequest(linkedSr)
                .subject(subject.trim())
                .description(description.trim())
                .contactPhone(StringUtils.hasText(contactPhone) ? contactPhone.trim() : customer.getPhone())
                .priority(priority)
                .status(SupportTicket.Status.OPEN)
                .unreadForCustomer(false)
                .unreadForAdmin(true)
                .createdAt(now)
                .updatedAt(now)
                .build());

        ticket.setTicketNo("TKT-" + (1000 + ticket.getId()));
        ticket = ticketRepository.save(ticket);

        TicketMessage initialMsg = messageRepository.save(TicketMessage.builder()
                .ticket(ticket)
                .sender(customer)
                .senderRole("CUSTOMER")
                .message(description.trim())
                .isInternal(false)
                .createdAt(now)
                .build());

        saveAttachments(ticket, initialMsg, files, customer);

        notifyAdmins("New " + priority.name() + " Support Ticket " + ticket.getTicketNo()
                + " from " + customer.getName() + ": " + ticket.getSubject());

        return buildTicketDetail(ticket, false);
    }

    @Transactional(readOnly = true)
    public List<SupportDtos.TicketSummaryDto> getCustomerTickets(CustomUserDetails currentUser) {
        return ticketRepository.findByCustomerIdOrderByUpdatedAtDesc(currentUser.getId()).stream()
                .map(this::toTicketSummary)
                .toList();
    }

    @Transactional
    public SupportDtos.TicketDetailDto getCustomerTicketDetail(Long ticketId, CustomUserDetails currentUser) {
        SupportTicket ticket = getTicketOrThrow(ticketId);
        assertTicketOwner(ticket, currentUser.getId());
        if (Boolean.TRUE.equals(ticket.getUnreadForCustomer())) {
            ticket.setUnreadForCustomer(false);
            ticket = ticketRepository.save(ticket);
        }
        return buildTicketDetail(ticket, false);
    }

    @Transactional
    public SupportDtos.TicketDetailDto addCustomerReply(
            Long ticketId, String message, List<MultipartFile> files, CustomUserDetails currentUser) {
        SupportTicket ticket = getTicketOrThrow(ticketId);
        assertTicketOwner(ticket, currentUser.getId());

        if (ticket.getStatus() == SupportTicket.Status.CLOSED) {
            throw new InvalidTransitionException("Closed tickets cannot be replied to.");
        }
        if (!StringUtils.hasText(message) && (files == null || files.stream().allMatch(f -> f == null || f.isEmpty()))) {
            throw new BadRequestException("Reply message or attachment is required.");
        }
        validateFiles(files);

        User customer = ticket.getCustomer();
        LocalDateTime now = LocalDateTime.now();
        TicketMessage msg = messageRepository.save(TicketMessage.builder()
                .ticket(ticket)
                .sender(customer)
                .senderRole("CUSTOMER")
                .message(StringUtils.hasText(message) ? message.trim() : "(Attachment)")
                .isInternal(false)
                .createdAt(now)
                .build());

        saveAttachments(ticket, msg, files, customer);

        if (ticket.getStatus() == SupportTicket.Status.WAITING_FOR_CUSTOMER
                || ticket.getStatus() == SupportTicket.Status.RESOLVED) {
            ticket.setStatus(SupportTicket.Status.OPEN);
            ticket.setResolvedAt(null);
        }
        ticket.setUnreadForAdmin(true);
        ticket.setUpdatedAt(now);
        ticket = ticketRepository.save(ticket);

        notifyAdmins("Customer reply on " + ticket.getTicketNo() + " (" + customer.getName() + "): " + ticket.getSubject());
        return buildTicketDetail(ticket, false);
    }

    @Transactional
    public SupportDtos.TicketDetailDto reopenCustomerTicket(Long ticketId, String reason, CustomUserDetails currentUser) {
        SupportTicket ticket = getTicketOrThrow(ticketId);
        assertTicketOwner(ticket, currentUser.getId());

        if (ticket.getStatus() != SupportTicket.Status.RESOLVED) {
            throw new InvalidTransitionException("Only RESOLVED tickets can be reopened.");
        }
        if (!canReopenTicket(ticket)) {
            throw new InvalidTransitionException("Tickets can only be reopened within " + REOPEN_WINDOW_DAYS + " days of resolution.");
        }

        LocalDateTime now = LocalDateTime.now();
        ticket.setStatus(SupportTicket.Status.OPEN);
        ticket.setResolvedAt(null);
        ticket.setUnreadForAdmin(true);
        ticket.setUpdatedAt(now);
        ticket = ticketRepository.save(ticket);

        String note = StringUtils.hasText(reason) ? "Reopened by customer: " + reason.trim() : "Ticket reopened by customer.";
        messageRepository.save(TicketMessage.builder()
                .ticket(ticket)
                .sender(ticket.getCustomer())
                .senderRole("CUSTOMER")
                .message(note)
                .isInternal(false)
                .createdAt(now)
                .build());

        notifyAdmins("Ticket " + ticket.getTicketNo() + " reopened by " + ticket.getCustomer().getName() + ".");
        return buildTicketDetail(ticket, false);
    }

    @Transactional
    public SupportDtos.TicketSummaryDto rateCustomerTicket(Long ticketId, Integer rating, String comment, CustomUserDetails currentUser) {
        SupportTicket ticket = getTicketOrThrow(ticketId);
        assertTicketOwner(ticket, currentUser.getId());

        if (ticket.getStatus() != SupportTicket.Status.RESOLVED && ticket.getStatus() != SupportTicket.Status.CLOSED) {
            throw new InvalidTransitionException("You can rate a ticket once it is RESOLVED or CLOSED.");
        }
        if (rating == null || rating < 1 || rating > 5) {
            throw new BadRequestException("Rating must be between 1 and 5.");
        }
        ticket.setRating(rating);
        ticket.setRatingComment(StringUtils.hasText(comment) ? comment.trim() : null);
        ticket.setUpdatedAt(LocalDateTime.now());
        return toTicketSummary(ticketRepository.save(ticket));
    }

    @Transactional
    public SupportDtos.CallbackDto createCallbackRequest(SupportDtos.CallbackCreateRequest req, CustomUserDetails currentUser) {
        SupportSettings settings = getOrCreateSettings();
        if (!Boolean.TRUE.equals(settings.getCallbacksEnabled())) {
            throw new BadRequestException("Callback requests are currently disabled.");
        }
        if (req == null || !StringUtils.hasText(req.getPhone()) || !StringUtils.hasText(req.getPreferredTime())) {
            throw new BadRequestException("Phone number and preferred time are required.");
        }
        User customer = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));
        CallbackRequest saved = callbackRepository.save(CallbackRequest.builder()
                .customer(customer)
                .phone(req.getPhone().trim())
                .preferredTime(req.getPreferredTime().trim())
                .notes(StringUtils.hasText(req.getNotes()) ? req.getNotes().trim() : null)
                .status(CallbackRequest.CallbackStatus.PENDING)
                .createdAt(LocalDateTime.now())
                .build());
        notifyAdmins("Callback requested by " + customer.getName() + " (" + saved.getPhone() + ") — Preferred: " + saved.getPreferredTime());
        return toCallbackDto(saved);
    }

    @Transactional(readOnly = true)
    public List<SupportDtos.CallbackDto> getCustomerCallbacks(CustomUserDetails currentUser) {
        return callbackRepository.findByCustomerIdOrderByCreatedAtDesc(currentUser.getId()).stream()
                .map(this::toCallbackDto)
                .toList();
    }

    // ------------------------------------------------------------------
    // Admin Tickets, FAQs, Categories, Settings, Callbacks, Analytics
    // ------------------------------------------------------------------

    @Transactional(readOnly = true)
    public SupportDtos.AdminTicketPageResponse getAdminTickets(
            String statusStr, Long categoryId, String priorityStr,
            String fromDateStr, String toDateStr, String search, int page, int size) {
        SupportTicket.Status status = StringUtils.hasText(statusStr) && !"ALL".equalsIgnoreCase(statusStr)
                ? SupportTicket.Status.valueOf(statusStr.trim().toUpperCase(Locale.ENGLISH)) : null;
        SupportTicket.Priority priority = StringUtils.hasText(priorityStr) && !"ALL".equalsIgnoreCase(priorityStr)
                ? SupportTicket.Priority.valueOf(priorityStr.trim().toUpperCase(Locale.ENGLISH)) : null;

        LocalDateTime fromDate = StringUtils.hasText(fromDateStr)
                ? LocalDate.parse(fromDateStr.trim()).atStartOfDay() : null;
        LocalDateTime toDate = StringUtils.hasText(toDateStr)
                ? LocalDate.parse(toDateStr.trim()).atTime(23, 59, 59) : null;
        String q = StringUtils.hasText(search) ? search.trim() : null;

        Page<SupportTicket> result = ticketRepository.searchAdminTickets(
                status, categoryId, priority, fromDate, toDate, q,
                PageRequest.of(Math.max(0, page), Math.min(50, Math.max(1, size)), Sort.by(Sort.Direction.DESC, "updatedAt"))
        );

        long openCount = ticketRepository.countByStatusIn(List.of(
                SupportTicket.Status.OPEN, SupportTicket.Status.IN_PROGRESS, SupportTicket.Status.WAITING_FOR_CUSTOMER));

        return SupportDtos.AdminTicketPageResponse.builder()
                .tickets(result.getContent().stream().map(this::toTicketSummary).toList())
                .openCount(openCount)
                .page(result.getNumber())
                .size(result.getSize())
                .totalElements(result.getTotalElements())
                .totalPages(result.getTotalPages())
                .build();
    }

    @Transactional
    public SupportDtos.TicketDetailDto getAdminTicketDetail(Long ticketId) {
        SupportTicket ticket = getTicketOrThrow(ticketId);
        if (Boolean.TRUE.equals(ticket.getUnreadForAdmin())) {
            ticket.setUnreadForAdmin(false);
            ticket = ticketRepository.save(ticket);
        }
        return buildTicketDetail(ticket, true);
    }

    @Transactional
    public SupportDtos.TicketDetailDto addAdminReply(
            Long ticketId, String message, boolean isInternal, List<MultipartFile> files, CustomUserDetails actor) {
        SupportTicket ticket = getTicketOrThrow(ticketId);
        if (!isInternal && ticket.getStatus() == SupportTicket.Status.CLOSED) {
            throw new InvalidTransitionException("Closed tickets cannot receive public replies.");
        }
        if (!StringUtils.hasText(message) && (files == null || files.stream().allMatch(f -> f == null || f.isEmpty()))) {
            throw new BadRequestException("Message or attachment is required.");
        }
        validateFiles(files);

        User adminUser = userRepository.findById(actor.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Admin not found"));

        LocalDateTime now = LocalDateTime.now();
        TicketMessage msg = messageRepository.save(TicketMessage.builder()
                .ticket(ticket)
                .sender(adminUser)
                .senderRole("ADMIN")
                .message(StringUtils.hasText(message) ? message.trim() : "(Attachment)")
                .isInternal(isInternal)
                .createdAt(now)
                .build());

        saveAttachments(ticket, msg, files, adminUser);

        if (!isInternal) {
            if (ticket.getStatus() == SupportTicket.Status.OPEN) {
                ticket.setStatus(SupportTicket.Status.IN_PROGRESS);
            }
            ticket.setUnreadForCustomer(true);
            notifyCustomer(ticket, "Support replied on " + ticket.getTicketNo() + ": " + ticket.getSubject());
        }
        if (ticket.getAssignedAdmin() == null) {
            ticket.setAssignedAdmin(adminUser);
        }
        ticket.setUpdatedAt(now);
        ticket = ticketRepository.save(ticket);
        return buildTicketDetail(ticket, true);
    }

    @Transactional
    public SupportDtos.TicketSummaryDto updateTicketStatus(Long ticketId, String statusStr) {
        SupportTicket ticket = getTicketOrThrow(ticketId);
        SupportTicket.Status next;
        try {
            next = SupportTicket.Status.valueOf(statusStr.trim().toUpperCase(Locale.ENGLISH));
        } catch (Exception ex) {
            throw new BadRequestException("Invalid status: " + statusStr);
        }
        LocalDateTime now = LocalDateTime.now();
        ticket.setStatus(next);
        if (next == SupportTicket.Status.RESOLVED) {
            ticket.setResolvedAt(now);
        } else if (next == SupportTicket.Status.OPEN || next == SupportTicket.Status.IN_PROGRESS) {
            ticket.setResolvedAt(null);
        }
        ticket.setUnreadForCustomer(true);
        ticket.setUpdatedAt(now);
        SupportTicket saved = ticketRepository.save(ticket);

        notifyCustomer(saved, "Your support ticket " + saved.getTicketNo() + " status is now " + next.name() + ".");
        return toTicketSummary(saved);
    }

    @Transactional
    public SupportDtos.TicketSummaryDto updateTicketPriority(Long ticketId, String priorityStr) {
        SupportTicket ticket = getTicketOrThrow(ticketId);
        ticket.setPriority(parsePriority(priorityStr));
        ticket.setUpdatedAt(LocalDateTime.now());
        return toTicketSummary(ticketRepository.save(ticket));
    }

    @Transactional
    public SupportDtos.TicketSummaryDto assignTicketAdmin(Long ticketId, Long adminId) {
        SupportTicket ticket = getTicketOrThrow(ticketId);
        if (adminId == null) {
            ticket.setAssignedAdmin(null);
        } else {
            User admin = userRepository.findById(adminId)
                    .orElseThrow(() -> new ResourceNotFoundException("Admin not found: " + adminId));
            if (admin.getRole() != User.Role.ADMIN) {
                throw new BadRequestException("Assigned user must have ADMIN role.");
            }
            ticket.setAssignedAdmin(admin);
        }
        ticket.setUpdatedAt(LocalDateTime.now());
        return toTicketSummary(ticketRepository.save(ticket));
    }

    // Categories CRUD
    @Transactional
    public SupportDtos.CategoryDto createCategory(SupportDtos.CategorySaveRequest req) {
        if (req == null || !StringUtils.hasText(req.getName())) {
            throw new BadRequestException("Category name is required.");
        }
        if (categoryRepository.findByNameIgnoreCase(req.getName().trim()).isPresent()) {
            throw new BadRequestException("Category already exists: " + req.getName().trim());
        }
        SupportCategory saved = categoryRepository.save(SupportCategory.builder()
                .name(req.getName().trim())
                .displayOrder(req.getDisplayOrder() != null ? req.getDisplayOrder() : 0)
                .active(req.getActive() == null || req.getActive())
                .build());
        return toCategoryDto(saved);
    }

    @Transactional
    public SupportDtos.CategoryDto updateCategory(Long id, SupportDtos.CategorySaveRequest req) {
        SupportCategory cat = categoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found: " + id));
        if (req != null) {
            if (StringUtils.hasText(req.getName())) cat.setName(req.getName().trim());
            if (req.getDisplayOrder() != null) cat.setDisplayOrder(req.getDisplayOrder());
            if (req.getActive() != null) cat.setActive(req.getActive());
        }
        return toCategoryDto(categoryRepository.save(cat));
    }

    @Transactional
    public void deleteCategory(Long id) {
        SupportCategory cat = categoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found: " + id));
        cat.setActive(false);
        categoryRepository.save(cat);
    }

    // FAQs CRUD
    @Transactional(readOnly = true)
    public List<SupportDtos.FaqDto> listAllFaqsAdmin() {
        return faqRepository.findAllByOrderByCategoryDisplayOrderAscDisplayOrderAscIdAsc().stream()
                .map(this::toFaqDto)
                .toList();
    }

    @Transactional
    public SupportDtos.FaqDto createFaq(SupportDtos.FaqSaveRequest req) {
        if (req == null || req.getCategoryId() == null || !StringUtils.hasText(req.getQuestion()) || !StringUtils.hasText(req.getAnswer())) {
            throw new BadRequestException("Category, question, and answer are required.");
        }
        SupportCategory cat = categoryRepository.findById(req.getCategoryId())
                .orElseThrow(() -> new ResourceNotFoundException("Category not found: " + req.getCategoryId()));
        Faq saved = faqRepository.save(Faq.builder()
                .category(cat)
                .question(req.getQuestion().trim())
                .answer(req.getAnswer().trim())
                .displayOrder(req.getDisplayOrder() != null ? req.getDisplayOrder() : 0)
                .active(req.getActive() == null || req.getActive())
                .helpfulYes(0)
                .helpfulNo(0)
                .build());
        return toFaqDto(saved);
    }

    @Transactional
    public SupportDtos.FaqDto updateFaq(Long id, SupportDtos.FaqSaveRequest req) {
        Faq faq = faqRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("FAQ not found: " + id));
        if (req.getCategoryId() != null) {
            SupportCategory cat = categoryRepository.findById(req.getCategoryId())
                    .orElseThrow(() -> new ResourceNotFoundException("Category not found: " + req.getCategoryId()));
            faq.setCategory(cat);
        }
        if (StringUtils.hasText(req.getQuestion())) faq.setQuestion(req.getQuestion().trim());
        if (StringUtils.hasText(req.getAnswer())) faq.setAnswer(req.getAnswer().trim());
        if (req.getDisplayOrder() != null) faq.setDisplayOrder(req.getDisplayOrder());
        if (req.getActive() != null) faq.setActive(req.getActive());
        return toFaqDto(faqRepository.save(faq));
    }

    @Transactional
    public void deleteFaq(Long id) {
        faqRepository.deleteById(id);
    }

    // Settings
    @Transactional
    public SupportDtos.SupportSettingsDto updateContactSettings(SupportDtos.SupportSettingsDto req) {
        SupportSettings s = getOrCreateSettings();
        if (req != null) {
            if (StringUtils.hasText(req.getPhone())) s.setPhone(req.getPhone().trim());
            if (StringUtils.hasText(req.getEmail())) s.setEmail(req.getEmail().trim());
            if (StringUtils.hasText(req.getAddress())) s.setAddress(req.getAddress().trim());
            if (StringUtils.hasText(req.getWorkingHours())) s.setWorkingHours(req.getWorkingHours().trim());
            if (req.getCallbacksEnabled() != null) s.setCallbacksEnabled(req.getCallbacksEnabled());
        }
        return toSettingsDto(settingsRepository.save(s));
    }

    // Callbacks
    @Transactional(readOnly = true)
    public List<SupportDtos.CallbackDto> listAllCallbacksAdmin() {
        return callbackRepository.findAllByOrderByStatusAscCreatedAtDesc().stream()
                .map(this::toCallbackDto)
                .toList();
    }

    @Transactional
    public SupportDtos.CallbackDto markCallbackDone(Long id) {
        CallbackRequest cb = callbackRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Callback request not found: " + id));
        cb.setStatus(CallbackRequest.CallbackStatus.DONE);
        cb.setCompletedAt(LocalDateTime.now());
        return toCallbackDto(callbackRepository.save(cb));
    }

    // Analytics
    @Transactional(readOnly = true)
    public SupportDtos.SupportAnalyticsDto getAnalytics() {
        List<SupportTicket> all = ticketRepository.findAll();
        Map<String, Long> byCat = new LinkedHashMap<>();
        Map<String, Long> byStatus = new LinkedHashMap<>();
        for (SupportTicket.Status st : SupportTicket.Status.values()) {
            byStatus.put(st.name(), 0L);
        }

        double totalResHours = 0.0;
        long resCount = 0;
        double totalRating = 0.0;
        long ratedCount = 0;
        long openCount = 0;

        for (SupportTicket t : all) {
            String catName = t.getCategory() != null ? t.getCategory().getName() : "Other";
            byCat.merge(catName, 1L, Long::sum);
            byStatus.merge(t.getStatus().name(), 1L, Long::sum);

            if (t.getStatus() == SupportTicket.Status.OPEN
                    || t.getStatus() == SupportTicket.Status.IN_PROGRESS
                    || t.getStatus() == SupportTicket.Status.WAITING_FOR_CUSTOMER) {
                openCount++;
            }
            if (t.getResolvedAt() != null && t.getCreatedAt() != null) {
                long mins = Duration.between(t.getCreatedAt(), t.getResolvedAt()).toMinutes();
                totalResHours += Math.max(0, mins) / 60.0;
                resCount++;
            }
            if (t.getRating() != null) {
                totalRating += t.getRating();
                ratedCount++;
            }
        }

        return SupportDtos.SupportAnalyticsDto.builder()
                .totalTickets(all.size())
                .openTickets(openCount)
                .byCategory(byCat)
                .byStatus(byStatus)
                .averageResolutionHours(resCount > 0 ? Math.round((totalResHours / resCount) * 10.0) / 10.0 : null)
                .averageRating(ratedCount > 0 ? Math.round((totalRating / ratedCount) * 10.0) / 10.0 : null)
                .ratedCount(ratedCount)
                .build();
    }

    // Auto-close RESOLVED tickets after 7 days without customer reply
    @Scheduled(fixedDelay = 3600000)
    @Transactional
    public void autoCloseResolvedTickets() {
        LocalDateTime cutoff = LocalDateTime.now().minusDays(REOPEN_WINDOW_DAYS);
        List<SupportTicket> stale = ticketRepository.findByStatusAndResolvedAtBefore(SupportTicket.Status.RESOLVED, cutoff);
        for (SupportTicket t : stale) {
            if (t.getUpdatedAt() != null && t.getUpdatedAt().isAfter(cutoff)) {
                continue;
            }
            t.setStatus(SupportTicket.Status.CLOSED);
            t.setUpdatedAt(LocalDateTime.now());
            ticketRepository.save(t);
            notifyCustomer(t, "Support ticket " + t.getTicketNo() + " was automatically closed after " + REOPEN_WINDOW_DAYS + " days.");
        }
    }

    public Path resolveAttachmentPath(String filename) {
        if (!StringUtils.hasText(filename) || filename.contains("..") || filename.contains("/") || filename.contains("\\")) {
            throw new BadRequestException("Invalid attachment filename.");
        }
        return SUPPORT_UPLOAD_DIR.resolve(filename).normalize();
    }

    public String getSignedAttachmentUrlIfRemote(String filename) {
        if (!StringUtils.hasText(filename) || filename.contains("..") || filename.contains("/") || filename.contains("\\")) {
            throw new BadRequestException("Invalid attachment filename.");
        }
        if (supabaseStorageService != null && supabaseStorageService.isConfigured()) {
            return supabaseStorageService.createSignedUrl("support/" + filename);
        }
        return null;
    }

    // ------------------------------------------------------------------
    // Internal Helpers
    // ------------------------------------------------------------------

    private void validateFiles(List<MultipartFile> files) {
        if (files == null || files.isEmpty()) return;
        List<MultipartFile> nonEmpty = files.stream().filter(f -> f != null && !f.isEmpty()).toList();
        if (nonEmpty.size() > MAX_FILES_PER_REQUEST) {
            throw new BadRequestException("Maximum " + MAX_FILES_PER_REQUEST + " attachments allowed.");
        }
        for (MultipartFile file : nonEmpty) {
            if (file.getSize() > MAX_FILE_BYTES) {
                throw new BadRequestException("Each attachment must be 5 MB or smaller.");
            }
            String contentType = file.getContentType() != null ? file.getContentType().toLowerCase(Locale.ENGLISH) : "";
            String orig = file.getOriginalFilename() != null ? file.getOriginalFilename().toLowerCase(Locale.ENGLISH) : "";
            String ext = "";
            int dot = orig.lastIndexOf('.');
            if (dot >= 0) ext = orig.substring(dot);

            if (!ALLOWED_CONTENT_TYPES.contains(contentType) || !ALLOWED_EXTENSIONS.contains(ext)) {
                throw new BadRequestException("Only image (PNG, JPG, WEBP, GIF) and PDF attachments are allowed.");
            }
        }
    }

    private void saveAttachments(SupportTicket ticket, TicketMessage msg, List<MultipartFile> files, User uploader) {
        if (files == null || files.isEmpty()) return;
        try {
            Files.createDirectories(SUPPORT_UPLOAD_DIR);
            for (MultipartFile file : files) {
                if (file == null || file.isEmpty()) continue;
                String original = file.getOriginalFilename() != null ? file.getOriginalFilename() : "attachment";
                String ext = "";
                int dot = original.lastIndexOf('.');
                if (dot >= 0 && dot < original.length() - 1) {
                    ext = original.substring(dot).replaceAll("[^a-zA-Z0-9.]", "");
                }
                String storedName = UUID.randomUUID() + ext;
                if (supabaseStorageService != null && supabaseStorageService.isConfigured()) {
                    supabaseStorageService.uploadPrivate("support/" + storedName, file.getBytes(), file.getContentType());
                } else {
                    Files.createDirectories(SUPPORT_UPLOAD_DIR);
                    Path target = SUPPORT_UPLOAD_DIR.resolve(storedName);
                    Files.write(target, file.getBytes());
                }

                attachmentRepository.save(TicketAttachment.builder()
                        .ticket(ticket)
                        .message(msg)
                        .fileUrl("/api/support/attachments/" + storedName)
                        .fileName(original)
                        .contentType(file.getContentType())
                        .fileSize(file.getSize())
                        .uploadedBy(uploader)
                        .createdAt(LocalDateTime.now())
                        .build());
            }
        } catch (IOException ex) {
            throw new BadRequestException("Failed to store attachment: " + ex.getMessage());
        }
    }

    private SupportTicket.Priority parsePriority(String raw) {
        if (!StringUtils.hasText(raw)) return SupportTicket.Priority.NORMAL;
        try {
            return SupportTicket.Priority.valueOf(raw.trim().toUpperCase(Locale.ENGLISH));
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException("Invalid priority: " + raw);
        }
    }

    private SupportTicket getTicketOrThrow(Long id) {
        return ticketRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Support ticket not found: " + id));
    }

    private void assertTicketOwner(SupportTicket ticket, Long customerId) {
        if (ticket.getCustomer() == null || !ticket.getCustomer().getId().equals(customerId)) {
            throw new ForbiddenException("You do not have access to this support ticket.");
        }
    }

    private boolean canReopenTicket(SupportTicket ticket) {
        if (ticket.getStatus() != SupportTicket.Status.RESOLVED || ticket.getResolvedAt() == null) {
            return false;
        }
        return Duration.between(ticket.getResolvedAt(), LocalDateTime.now()).toDays() < REOPEN_WINDOW_DAYS;
    }

    private SupportSettings getOrCreateSettings() {
        return settingsRepository.findById(1L).orElseGet(() -> settingsRepository.save(SupportSettings.builder()
                .id(1L)
                .phone("+91 90198 54584")
                .email("support@carlofy.com")
                .address("Carlofy Flagship Hub, 100 Feet Road, Indiranagar, Bengaluru 560038")
                .workingHours("Mon - Sun: 08:00 AM - 10:00 PM IST (SOS 24/7)")
                .callbacksEnabled(true)
                .build()));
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

    private void notifyCustomer(SupportTicket ticket, String msg) {
        User customer = ticket.getCustomer();
        if (customer == null) return;
        saveNotification(customer, msg);

        if (smsEnabled && StringUtils.hasText(ticket.getContactPhone())) {
            System.out.printf("[SMS SUPPORT] To %s: %s%n", ticket.getContactPhone(), msg);
        }
        if (mailSender != null && StringUtils.hasText(mailUsername) && StringUtils.hasText(customer.getEmail())) {
            try {
                MimeMessage mime = mailSender.createMimeMessage();
                MimeMessageHelper helper = new MimeMessageHelper(mime, true, "UTF-8");
                helper.setFrom(mailUsername, "Carlofy Support");
                helper.setTo(customer.getEmail());
                helper.setSubject("Carlofy Support • " + ticket.getTicketNo() + " (" + ticket.getStatus().name() + ")");
                helper.setText(
                        "<div style='font-family:sans-serif;max-width:480px;margin:auto;padding:24px;background:#08090c;color:#fff;border:1px solid #d9ff3f44;border-radius:16px;'>"
                                + "<h2 style='color:#d9ff3f;font-style:italic;margin:0 0 10px;'>" + ticket.getTicketNo() + " • " + ticket.getStatus().name() + "</h2>"
                                + "<p style='color:#e2e8f0;font-size:14px;line-height:1.6;'>" + escapeHtml(msg) + "</p>"
                                + "</div>",
                        true
                );
                mailSender.send(mime);
            } catch (Exception ex) {
                System.err.println("[EMAIL SUPPORT WARNING] Failed to notify customer " + customer.getEmail() + ": " + ex.getMessage());
            }
        }
    }

    private String escapeHtml(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }

    private SupportDtos.CategoryDto toCategoryDto(SupportCategory c) {
        return SupportDtos.CategoryDto.builder()
                .id(c.getId())
                .name(c.getName())
                .displayOrder(c.getDisplayOrder())
                .active(c.getActive())
                .build();
    }

    private SupportDtos.FaqDto toFaqDto(Faq f) {
        return SupportDtos.FaqDto.builder()
                .id(f.getId())
                .categoryId(f.getCategory() != null ? f.getCategory().getId() : null)
                .categoryName(f.getCategory() != null ? f.getCategory().getName() : null)
                .question(f.getQuestion())
                .answer(f.getAnswer())
                .displayOrder(f.getDisplayOrder())
                .active(f.getActive())
                .helpfulYes(f.getHelpfulYes())
                .helpfulNo(f.getHelpfulNo())
                .build();
    }

    private SupportDtos.SupportSettingsDto toSettingsDto(SupportSettings s) {
        return SupportDtos.SupportSettingsDto.builder()
                .phone(s.getPhone())
                .email(s.getEmail())
                .address(s.getAddress())
                .workingHours(s.getWorkingHours())
                .callbacksEnabled(s.getCallbacksEnabled())
                .build();
    }

    private SupportDtos.AttachmentDto toAttachmentDto(TicketAttachment a) {
        return SupportDtos.AttachmentDto.builder()
                .id(a.getId())
                .messageId(a.getMessage() != null ? a.getMessage().getId() : null)
                .fileUrl(a.getFileUrl())
                .fileName(a.getFileName())
                .contentType(a.getContentType())
                .fileSize(a.getFileSize())
                .createdAt(a.getCreatedAt())
                .build();
    }

    private SupportDtos.TicketSummaryDto toTicketSummary(SupportTicket t) {
        ServiceRequest sr = t.getServiceRequest();
        String srLabel = sr != null
                ? ("SR-" + sr.getId() + " • " + sr.getServiceType() + (sr.getCar() != null ? " (" + sr.getCar().getNumber() + ")" : ""))
                : null;
        return SupportDtos.TicketSummaryDto.builder()
                .id(t.getId())
                .ticketNo(t.getTicketNo())
                .customerId(t.getCustomer().getId())
                .customerName(t.getCustomer().getName())
                .customerEmail(t.getCustomer().getEmail())
                .customerPhone(t.getCustomer().getPhone())
                .categoryId(t.getCategory().getId())
                .categoryName(t.getCategory().getName())
                .serviceRequestId(sr != null ? sr.getId() : null)
                .serviceRequestLabel(srLabel)
                .subject(t.getSubject())
                .description(t.getDescription())
                .contactPhone(t.getContactPhone())
                .priority(t.getPriority().name())
                .status(t.getStatus().name())
                .assignedAdminId(t.getAssignedAdmin() != null ? t.getAssignedAdmin().getId() : null)
                .assignedAdminName(t.getAssignedAdmin() != null ? t.getAssignedAdmin().getName() : null)
                .rating(t.getRating())
                .ratingComment(t.getRatingComment())
                .unreadForCustomer(t.getUnreadForCustomer())
                .unreadForAdmin(t.getUnreadForAdmin())
                .canReopen(canReopenTicket(t))
                .createdAt(t.getCreatedAt())
                .updatedAt(t.getUpdatedAt())
                .resolvedAt(t.getResolvedAt())
                .build();
    }

    private SupportDtos.TicketDetailDto buildTicketDetail(SupportTicket ticket, boolean includeInternal) {
        List<TicketMessage> msgs = includeInternal
                ? messageRepository.findByTicketIdOrderByCreatedAtAsc(ticket.getId())
                : messageRepository.findByTicketIdAndIsInternalFalseOrderByCreatedAtAsc(ticket.getId());

        List<TicketAttachment> allAtts = attachmentRepository.findByTicketIdOrderByCreatedAtAsc(ticket.getId());
        Set<Long> visibleMsgIds = new HashSet<>();
        for (TicketMessage m : msgs) visibleMsgIds.add(m.getId());

        List<SupportDtos.AttachmentDto> visibleAtts = allAtts.stream()
                .filter(a -> a.getMessage() == null || visibleMsgIds.contains(a.getMessage().getId()))
                .map(this::toAttachmentDto)
                .toList();

        List<SupportDtos.MessageDto> msgDtos = msgs.stream()
                .map(m -> SupportDtos.MessageDto.builder()
                        .id(m.getId())
                        .senderId(m.getSender().getId())
                        .senderName(m.getSender().getName())
                        .senderRole(m.getSenderRole())
                        .message(m.getMessage())
                        .isInternal(m.getIsInternal())
                        .createdAt(m.getCreatedAt())
                        .attachments(visibleAtts.stream()
                                .filter(a -> m.getId().equals(a.getMessageId()))
                                .toList())
                        .build())
                .toList();

        return SupportDtos.TicketDetailDto.builder()
                .ticket(toTicketSummary(ticket))
                .messages(msgDtos)
                .attachments(visibleAtts)
                .build();
    }

    private SupportDtos.CallbackDto toCallbackDto(CallbackRequest cb) {
        return SupportDtos.CallbackDto.builder()
                .id(cb.getId())
                .customerId(cb.getCustomer().getId())
                .customerName(cb.getCustomer().getName())
                .customerEmail(cb.getCustomer().getEmail())
                .phone(cb.getPhone())
                .preferredTime(cb.getPreferredTime())
                .notes(cb.getNotes())
                .status(cb.getStatus().name())
                .createdAt(cb.getCreatedAt())
                .completedAt(cb.getCompletedAt())
                .build();
    }
}
