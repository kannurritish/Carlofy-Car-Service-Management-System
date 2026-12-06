package com.carlofy.backend.controller;

import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ResourceNotFoundException;
import com.carlofy.backend.model.AdminAuditLog;
import com.carlofy.backend.model.PasswordResetRequest;
import com.carlofy.backend.model.User;
import com.carlofy.backend.repository.AdminAuditLogRepository;
import com.carlofy.backend.repository.PasswordResetRequestRepository;
import com.carlofy.backend.repository.UserRepository;
import com.carlofy.backend.security.CustomUserDetails;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/password-requests")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminPasswordRequestController {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final String LOWER = "abcdefghijkmnopqrstuvwxyz";
    private static final String DIGITS = "23456789";
    private static final String SYMBOLS = "!@#$%&*";
    private static final String ALL = UPPER + LOWER + DIGITS + SYMBOLS;

    private final PasswordResetRequestRepository requestRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AdminAuditLogRepository auditLogRepository;

    @GetMapping
    public ResponseEntity<Map<String, Object>> listRequests(
            @RequestParam(value = "status", required = false) String status
    ) {
        List<PasswordResetRequest> rows;
        if (StringUtils.hasText(status) && !"ALL".equalsIgnoreCase(status.trim())) {
            rows = requestRepository.findByStatusWithDetails(status.trim().toLowerCase(Locale.ROOT));
        } else {
            rows = requestRepository.findAllWithDetails();
        }
        long pendingCount = requestRepository.countByStatus("pending");
        return ResponseEntity.ok(Map.of(
                "pendingCount", pendingCount,
                "requests", rows.stream().map(this::toDto).toList()
        ));
    }

    @PostMapping("/{id}/reset")
    public ResponseEntity<Map<String, Object>> resetPassword(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> payload,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        PasswordResetRequest req = requestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Password reset request not found: " + id));
        if (!"pending".equalsIgnoreCase(req.getStatus())) {
            throw new BadRequestException("This password reset request is already " + req.getStatus() + ".");
        }

        User customer = req.getCustomer();
        if (customer == null) {
            customer = userRepository.findByEmail(req.getEmail()).orElse(null);
        }
        if (customer == null) {
            throw new ResourceNotFoundException("Customer account no longer exists for " + req.getEmail());
        }

        String requestedPassword = payload != null ? payload.get("newPassword") : null;
        String plainPassword;
        if (StringUtils.hasText(requestedPassword)) {
            if (!isStrongPassword(requestedPassword)) {
                throw new BadRequestException("Password must be at least 8 characters and include uppercase, lowercase, digit, and special character.");
            }
            plainPassword = requestedPassword;
        } else {
            plainPassword = generateStrongPassword(12);
        }

        customer.setPassword(passwordEncoder.encode(plainPassword));
        customer.setMustChangePassword(true);
        if (customer.getStatus() == User.UserStatus.PENDING) {
            customer.setStatus(User.UserStatus.ACTIVE);
        }
        userRepository.save(customer);

        User admin = userRepository.findById(currentUser.getId()).orElse(null);
        req.setStatus("completed");
        req.setCompletedAt(LocalDateTime.now());
        req.setHandledBy(admin);
        requestRepository.save(req);

        if (admin != null) {
            auditLogRepository.save(AdminAuditLog.builder()
                    .admin(admin)
                    .targetUser(customer)
                    .action(AdminAuditLog.AuditAction.RESET_PASSWORD)
                    .details("Admin completed password reset request #" + id + " (mustChangePassword=true)")
                    .createdAt(LocalDateTime.now())
                    .build());
        }

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("message", "Password reset completed. Share this password with the customer.");
        body.put("newPassword", plainPassword);
        body.put("request", toDto(req));
        return ResponseEntity.ok(body);
    }

    @PostMapping("/{id}/reject")
    public ResponseEntity<Map<String, Object>> rejectRequest(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        PasswordResetRequest req = requestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Password reset request not found: " + id));
        if (!"pending".equalsIgnoreCase(req.getStatus())) {
            throw new BadRequestException("This password reset request is already " + req.getStatus() + ".");
        }

        User admin = userRepository.findById(currentUser.getId()).orElse(null);
        req.setStatus("rejected");
        req.setCompletedAt(LocalDateTime.now());
        req.setHandledBy(admin);
        requestRepository.save(req);

        return ResponseEntity.ok(Map.of(
                "message", "Password reset request rejected.",
                "request", toDto(req)
        ));
    }

    private Map<String, Object> toDto(PasswordResetRequest r) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", r.getId());
        dto.put("customerId", r.getCustomer() != null ? r.getCustomer().getId() : null);
        dto.put("customerName", r.getCustomer() != null ? r.getCustomer().getName() : null);
        dto.put("email", r.getEmail());
        dto.put("phone", r.getCustomer() != null ? r.getCustomer().getPhone() : null);
        dto.put("status", r.getStatus());
        dto.put("createdAt", r.getCreatedAt());
        dto.put("completedAt", r.getCompletedAt());
        dto.put("handledByName", r.getHandledBy() != null ? r.getHandledBy().getName() : null);
        return dto;
    }

    private boolean isStrongPassword(String password) {
        if (password == null || password.length() < 8) return false;
        boolean hasUpper = false, hasLower = false, hasDigit = false, hasSpecial = false;
        String specialChars = "!@#$%^&*(),.?\":{}|<>";
        for (char c : password.toCharArray()) {
            if (Character.isUpperCase(c)) hasUpper = true;
            else if (Character.isLowerCase(c)) hasLower = true;
            else if (Character.isDigit(c)) hasDigit = true;
            else if (specialChars.indexOf(c) >= 0) hasSpecial = true;
        }
        return hasUpper && hasLower && hasDigit && hasSpecial;
    }

    private String generateStrongPassword(int length) {
        char[] chars = new char[length];
        chars[0] = UPPER.charAt(RANDOM.nextInt(UPPER.length()));
        chars[1] = LOWER.charAt(RANDOM.nextInt(LOWER.length()));
        chars[2] = DIGITS.charAt(RANDOM.nextInt(DIGITS.length()));
        chars[3] = SYMBOLS.charAt(RANDOM.nextInt(SYMBOLS.length()));
        for (int i = 4; i < length; i++) {
            chars[i] = ALL.charAt(RANDOM.nextInt(ALL.length()));
        }
        for (int i = chars.length - 1; i > 0; i--) {
            int j = RANDOM.nextInt(i + 1);
            char tmp = chars[i];
            chars[i] = chars[j];
            chars[j] = tmp;
        }
        return new String(chars);
    }
}
