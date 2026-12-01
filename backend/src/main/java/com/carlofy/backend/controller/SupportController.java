package com.carlofy.backend.controller;

import com.carlofy.backend.dto.SupportDtos;
import com.carlofy.backend.security.CustomUserDetails;
import com.carlofy.backend.service.SupportService;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.TimeUnit;

@RestController
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
public class SupportController {

    private final SupportService supportService;

    // ------------------------------------------------------------------
    // Shared Help Center & Attachments
    // ------------------------------------------------------------------

    @GetMapping("/api/support/categories")
    @PreAuthorize("isAuthenticated()")
    public List<SupportDtos.CategoryDto> getActiveCategories() {
        return supportService.listActiveCategories();
    }

    @GetMapping("/api/support/faqs")
    @PreAuthorize("isAuthenticated()")
    public List<SupportDtos.FaqDto> searchFaqs(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String q) {
        return supportService.searchActiveFaqs(category, q);
    }

    @PostMapping("/api/support/faqs/{id}/feedback")
    @PreAuthorize("isAuthenticated()")
    public SupportDtos.FaqDto submitFaqFeedback(
            @PathVariable Long id,
            @RequestBody SupportDtos.FaqFeedbackRequest req) {
        return supportService.submitFaqFeedback(id, req != null && Boolean.TRUE.equals(req.getHelpful()));
    }

    @GetMapping("/api/support/contact")
    @PreAuthorize("isAuthenticated()")
    public SupportDtos.SupportSettingsDto getContactInfo() {
        return supportService.getContactSettings();
    }

    @GetMapping("/api/support/attachments/{filename}")
    public ResponseEntity<Resource> serveAttachment(@PathVariable String filename) throws IOException {
        String signedUrl = supportService.getSignedAttachmentUrlIfRemote(filename);
        if (signedUrl != null) {
            return ResponseEntity.status(302)
                    .header("Location", signedUrl)
                    .build();
        }
        Path path = supportService.resolveAttachmentPath(filename);
        if (!Files.exists(path) || !Files.isRegularFile(path)) {
            return ResponseEntity.notFound().build();
        }
        String contentType = Files.probeContentType(path);
        MediaType mediaType = contentType != null ? MediaType.parseMediaType(contentType) : MediaType.APPLICATION_OCTET_STREAM;
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(7, TimeUnit.DAYS))
                .contentType(mediaType)
                .body(new FileSystemResource(path));
    }

    // ------------------------------------------------------------------
    // Customer Endpoints
    // ------------------------------------------------------------------

    @PostMapping(value = "/api/customer/tickets", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('CUSTOMER')")
    public SupportDtos.TicketDetailDto createTicket(
            @RequestParam Long categoryId,
            @RequestParam(required = false) Long serviceRequestId,
            @RequestParam String subject,
            @RequestParam String description,
            @RequestParam(required = false) String priority,
            @RequestParam(required = false) String contactPhone,
            @RequestParam(value = "files", required = false) List<MultipartFile> files,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return supportService.createCustomerTicket(
                categoryId, serviceRequestId, subject, description, priority, contactPhone, files, currentUser);
    }

    @GetMapping("/api/customer/tickets")
    @PreAuthorize("hasRole('CUSTOMER')")
    public List<SupportDtos.TicketSummaryDto> getMyTickets(@AuthenticationPrincipal CustomUserDetails currentUser) {
        return supportService.getCustomerTickets(currentUser);
    }

    @GetMapping("/api/customer/tickets/{id}")
    @PreAuthorize("hasRole('CUSTOMER')")
    public SupportDtos.TicketDetailDto getMyTicketDetail(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return supportService.getCustomerTicketDetail(id, currentUser);
    }

    @PostMapping(value = "/api/customer/tickets/{id}/messages", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('CUSTOMER')")
    public SupportDtos.TicketDetailDto replyToMyTicket(
            @PathVariable Long id,
            @RequestParam(required = false) String message,
            @RequestParam(value = "files", required = false) List<MultipartFile> files,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return supportService.addCustomerReply(id, message, files, currentUser);
    }

    @PostMapping("/api/customer/tickets/{id}/reopen")
    @PreAuthorize("hasRole('CUSTOMER')")
    public SupportDtos.TicketDetailDto reopenMyTicket(
            @PathVariable Long id,
            @RequestBody(required = false) SupportDtos.ReopenRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return supportService.reopenCustomerTicket(id, payload != null ? payload.getReason() : null, currentUser);
    }

    @PostMapping("/api/customer/tickets/{id}/rate")
    @PreAuthorize("hasRole('CUSTOMER')")
    public SupportDtos.TicketSummaryDto rateMyTicket(
            @PathVariable Long id,
            @RequestBody SupportDtos.RateRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return supportService.rateCustomerTicket(
                id, payload != null ? payload.getRating() : null, payload != null ? payload.getComment() : null, currentUser);
    }

    @PostMapping("/api/customer/callback-requests")
    @PreAuthorize("hasRole('CUSTOMER')")
    public SupportDtos.CallbackDto requestCallback(
            @RequestBody SupportDtos.CallbackCreateRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return supportService.createCallbackRequest(payload, currentUser);
    }

    @GetMapping("/api/customer/callback-requests")
    @PreAuthorize("hasRole('CUSTOMER')")
    public List<SupportDtos.CallbackDto> getMyCallbacks(@AuthenticationPrincipal CustomUserDetails currentUser) {
        return supportService.getCustomerCallbacks(currentUser);
    }

    // ------------------------------------------------------------------
    // Admin Endpoints
    // ------------------------------------------------------------------

    @GetMapping("/api/admin/tickets")
    @PreAuthorize("hasRole('ADMIN')")
    public SupportDtos.AdminTicketPageResponse getAdminTickets(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) String priority,
            @RequestParam(required = false) String fromDate,
            @RequestParam(required = false) String toDate,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return supportService.getAdminTickets(status, categoryId, priority, fromDate, toDate, search, page, size);
    }

    @GetMapping("/api/admin/tickets/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public SupportDtos.TicketDetailDto getAdminTicketDetail(@PathVariable Long id) {
        return supportService.getAdminTicketDetail(id);
    }

    @PostMapping(value = "/api/admin/tickets/{id}/messages", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN')")
    public SupportDtos.TicketDetailDto replyAdminTicket(
            @PathVariable Long id,
            @RequestParam(required = false) String message,
            @RequestParam(defaultValue = "false") boolean isInternal,
            @RequestParam(value = "files", required = false) List<MultipartFile> files,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return supportService.addAdminReply(id, message, isInternal, files, currentUser);
    }

    @PatchMapping("/api/admin/tickets/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public SupportDtos.TicketSummaryDto updateTicketStatus(
            @PathVariable Long id,
            @RequestBody SupportDtos.StatusUpdateRequest req) {
        return supportService.updateTicketStatus(id, req.getStatus());
    }

    @PatchMapping("/api/admin/tickets/{id}/priority")
    @PreAuthorize("hasRole('ADMIN')")
    public SupportDtos.TicketSummaryDto updateTicketPriority(
            @PathVariable Long id,
            @RequestBody SupportDtos.PriorityUpdateRequest req) {
        return supportService.updateTicketPriority(id, req.getPriority());
    }

    @PatchMapping("/api/admin/tickets/{id}/assign")
    @PreAuthorize("hasRole('ADMIN')")
    public SupportDtos.TicketSummaryDto assignTicket(
            @PathVariable Long id,
            @RequestBody SupportDtos.AssignAdminRequest req) {
        return supportService.assignTicketAdmin(id, req.getAdminId());
    }

    @GetMapping("/api/admin/support/categories")
    @PreAuthorize("hasRole('ADMIN')")
    public List<SupportDtos.CategoryDto> getAllCategoriesAdmin() {
        return supportService.listAllCategoriesAdmin();
    }

    @PostMapping("/api/admin/support/categories")
    @PreAuthorize("hasRole('ADMIN')")
    public SupportDtos.CategoryDto createCategory(@RequestBody SupportDtos.CategorySaveRequest req) {
        return supportService.createCategory(req);
    }

    @PutMapping("/api/admin/support/categories/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public SupportDtos.CategoryDto updateCategory(
            @PathVariable Long id,
            @RequestBody SupportDtos.CategorySaveRequest req) {
        return supportService.updateCategory(id, req);
    }

    @DeleteMapping("/api/admin/support/categories/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public void deleteCategory(@PathVariable Long id) {
        supportService.deleteCategory(id);
    }

    @GetMapping("/api/admin/support/faqs")
    @PreAuthorize("hasRole('ADMIN')")
    public List<SupportDtos.FaqDto> getAllFaqsAdmin() {
        return supportService.listAllFaqsAdmin();
    }

    @PostMapping("/api/admin/support/faqs")
    @PreAuthorize("hasRole('ADMIN')")
    public SupportDtos.FaqDto createFaq(@RequestBody SupportDtos.FaqSaveRequest req) {
        return supportService.createFaq(req);
    }

    @PutMapping("/api/admin/support/faqs/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public SupportDtos.FaqDto updateFaq(
            @PathVariable Long id,
            @RequestBody SupportDtos.FaqSaveRequest req) {
        return supportService.updateFaq(id, req);
    }

    @DeleteMapping("/api/admin/support/faqs/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public void deleteFaq(@PathVariable Long id) {
        supportService.deleteFaq(id);
    }

    @GetMapping("/api/admin/support/settings")
    @PreAuthorize("hasRole('ADMIN')")
    public SupportDtos.SupportSettingsDto getSettingsAdmin() {
        return supportService.getContactSettings();
    }

    @PutMapping("/api/admin/support/settings")
    @PreAuthorize("hasRole('ADMIN')")
    public SupportDtos.SupportSettingsDto updateSettingsAdmin(@RequestBody SupportDtos.SupportSettingsDto req) {
        return supportService.updateContactSettings(req);
    }

    @GetMapping("/api/admin/support/callbacks")
    @PreAuthorize("hasRole('ADMIN')")
    public List<SupportDtos.CallbackDto> getCallbacksAdmin() {
        return supportService.listAllCallbacksAdmin();
    }

    @PatchMapping("/api/admin/support/callbacks/{id}/done")
    @PreAuthorize("hasRole('ADMIN')")
    public SupportDtos.CallbackDto markCallbackDone(@PathVariable Long id) {
        return supportService.markCallbackDone(id);
    }

    @GetMapping("/api/admin/support/analytics")
    @PreAuthorize("hasRole('ADMIN')")
    public SupportDtos.SupportAnalyticsDto getAnalyticsAdmin() {
        return supportService.getAnalytics();
    }
}
