package com.carlofy.backend.controller;

import com.carlofy.backend.dto.AdminUserDtos;
import com.carlofy.backend.dto.AssignMechanicRequest;
import com.carlofy.backend.dto.AuthResponse;
import com.carlofy.backend.dto.CreateMechanicRequest;
import com.carlofy.backend.dto.PickupOtpDtos;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ResourceNotFoundException;
import com.carlofy.backend.model.OtpAuditLog;
import com.carlofy.backend.model.ServiceRequest;
import com.carlofy.backend.model.User;
import com.carlofy.backend.repository.UserRepository;
import com.carlofy.backend.security.CustomUserDetails;
import com.carlofy.backend.service.AdminUserService;
import com.carlofy.backend.service.PickupOtpService;
import com.carlofy.backend.service.ServiceWorkflowService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
public class AdminUserController {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final ServiceWorkflowService workflowService;
    private final PickupOtpService pickupOtpService;
    private final JdbcTemplate jdbcTemplate;
    private final AdminUserService adminUserService;

    private boolean isValidPassword(String password) {
        if (password == null || password.length() < 8) return false;
        boolean hasUpper = false, hasLower = false, hasDigit = false, hasSpecial = false;
        String specialChars = "!@#$%^&*(),.?\":{}|<>";
        for (char c : password.toCharArray()) {
            if (Character.isUpperCase(c)) hasUpper = true;
            else if (Character.isLowerCase(c)) hasLower = true;
            else if (Character.isDigit(c)) hasDigit = true;
            else if (specialChars.indexOf(c) != -1) hasSpecial = true;
        }
        return hasUpper && hasLower && hasDigit && hasSpecial;
    }

    // =========================================================================
    // ADMIN USERS MANAGEMENT ENDPOINTS
    // =========================================================================

    @GetMapping("/users")
    public AdminUserDtos.AdminUserListResponse listUsers(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String role,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "newest") String sort) {
        return adminUserService.listUsers(search, role, status, page, size, sort);
    }

    @GetMapping("/users/{id}")
    public AdminUserDtos.AdminUserDetailDto getUserDetails(@PathVariable Long id) {
        return adminUserService.getUserDetails(id);
    }

    @PostMapping("/users")
    public ResponseEntity<AdminUserDtos.CreateAdminUserResponse> createUser(
            @Valid @RequestBody AdminUserDtos.CreateAdminUserRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(adminUserService.createUser(currentUser.getId(), payload));
    }

    @PutMapping("/users/{id}")
    public ResponseEntity<AdminUserDtos.AdminUserRowDto> updateUser(
            @PathVariable Long id,
            @Valid @RequestBody AdminUserDtos.UpdateAdminUserRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(adminUserService.updateUser(currentUser.getId(), id, payload));
    }

    @PatchMapping("/users/{id}/block")
    public ResponseEntity<AdminUserDtos.BlockUserResponse> blockUser(
            @PathVariable Long id,
            @Valid @RequestBody AdminUserDtos.BlockUserRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(adminUserService.blockUser(currentUser.getId(), id, payload));
    }

    @PatchMapping("/users/{id}/unblock")
    public ResponseEntity<AdminUserDtos.AdminUserRowDto> unblockUser(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(adminUserService.unblockUser(currentUser.getId(), id));
    }

    @PostMapping("/users/{id}/reset-password")
    public ResponseEntity<AdminUserDtos.ResetPasswordAdminResponse> resetUserPassword(
            @PathVariable Long id,
            @RequestBody(required = false) AdminUserDtos.ResetPasswordAdminRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(adminUserService.resetPassword(currentUser.getId(), id, payload));
    }

    @DeleteMapping("/users/{id}")
    public ResponseEntity<?> deleteUser(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        adminUserService.softDeleteUser(currentUser.getId(), id);
        return ResponseEntity.ok().build();
    }

    @GetMapping("/users/export")
    public ResponseEntity<String> exportUsersCsv(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String role,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "newest") String sort) {
        List<AdminUserDtos.AdminUserRowDto> rows = adminUserService.exportUsers(search, role, status, sort);
        StringBuilder csv = new StringBuilder();
        csv.append("ID,Name,Email,Phone,Role,Status,Blocked Reason,Joined At,Last Login At\n");
        for (AdminUserDtos.AdminUserRowDto u : rows) {
            csv.append(u.getId()).append(",")
               .append(csvEscape(u.getName())).append(",")
               .append(csvEscape(u.getEmail())).append(",")
               .append(csvEscape(u.getPhone())).append(",")
               .append(csvEscape(u.getRole())).append(",")
               .append(csvEscape(u.getStatus())).append(",")
               .append(csvEscape(u.getBlockedReason())).append(",")
               .append(u.getCreatedAt() != null ? u.getCreatedAt() : "").append(",")
               .append(u.getLastLoginAt() != null ? u.getLastLoginAt() : "")
               .append("\n");
        }
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"carlofy-users.csv\"")
                .contentType(MediaType.parseMediaType("text/csv"))
                .body(csv.toString());
    }

    // =========================================================================
    // MECHANICS ROSTER & SERVICE ASSIGNMENT ENDPOINTS
    // =========================================================================

    @GetMapping("/mechanics")
    public List<AuthResponse.UserDto> listMechanics(
            @RequestParam(required = false) String approvalStatus) {
        List<User> mechanics;
        if (approvalStatus != null && !approvalStatus.isBlank() && !"ALL".equalsIgnoreCase(approvalStatus)) {
            User.ApprovalStatus status = User.ApprovalStatus.valueOf(approvalStatus.toUpperCase());
            mechanics = userRepository.findByRoleAndApprovalStatus(User.Role.MECHANIC, status);
        } else {
            mechanics = userRepository.findByRole(User.Role.MECHANIC);
        }
        return mechanics.stream()
                .filter(m -> m.getStatus() != User.UserStatus.DELETED)
                .map(AuthResponse.UserDto::fromUser)
                .collect(Collectors.toList());
    }

    @PostMapping("/mechanics")
    public ResponseEntity<AuthResponse.UserDto> createMechanic(@Valid @RequestBody CreateMechanicRequest req) {
        if (userRepository.existsByEmailIgnoreCase(req.getEmail())) {
            throw new BadRequestException("Email is already taken!");
        }
        if (!isValidPassword(req.getPassword())) {
            throw new BadRequestException("Password must be at least 8 characters long and contain uppercase, lowercase, digits, and special characters.");
        }

        User mechanic = User.builder()
                .email(req.getEmail())
                .password(passwordEncoder.encode(req.getPassword()))
                .name(req.getName())
                .phone(req.getPhone())
                .role(User.Role.MECHANIC)
                .status(User.UserStatus.ACTIVE)
                .mustChangePassword(false)
                .specialization(req.getSpecialization())
                .experienceYears(req.getExperienceYears())
                .availability(req.getAvailability() != null ? req.getAvailability() : true)
                .approvalStatus(User.ApprovalStatus.APPROVED)
                .build();

        return ResponseEntity.ok(AuthResponse.UserDto.fromUser(userRepository.save(mechanic)));
    }

    @PatchMapping("/mechanics/{id}/approve")
    public ResponseEntity<AuthResponse.UserDto> approveMechanic(@PathVariable Long id) {
        User mechanic = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Mechanic not found: " + id));
        if (mechanic.getRole() != User.Role.MECHANIC) {
            throw new BadRequestException("Target user is not a mechanic.");
        }
        mechanic.setApprovalStatus(User.ApprovalStatus.APPROVED);
        mechanic.setStatus(User.UserStatus.ACTIVE);
        return ResponseEntity.ok(AuthResponse.UserDto.fromUser(userRepository.save(mechanic)));
    }

    @PatchMapping("/mechanics/{id}/suspend")
    public ResponseEntity<AuthResponse.UserDto> suspendMechanic(@PathVariable Long id) {
        User mechanic = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Mechanic not found: " + id));
        if (mechanic.getRole() != User.Role.MECHANIC) {
            throw new BadRequestException("Target user is not a mechanic.");
        }
        mechanic.setApprovalStatus(User.ApprovalStatus.SUSPENDED);
        return ResponseEntity.ok(AuthResponse.UserDto.fromUser(userRepository.save(mechanic)));
    }

    @DeleteMapping("/mechanics/{id}")
    @Transactional
    public ResponseEntity<?> deleteMechanic(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        if (currentUser.getId().equals(id)) {
            throw new BadRequestException("Cannot delete your own account.");
        }
        User mechanic = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Mechanic not found: " + id));
        if (mechanic.getRole() != User.Role.MECHANIC) {
            throw new BadRequestException("Target user is not a mechanic.");
        }

        jdbcTemplate.update(
                "UPDATE service_requests SET status = 'REQUESTED', mechanic_id = NULL, assigned_at = NULL WHERE mechanic_id = ? AND status = 'ASSIGNED'",
                id
        );
        jdbcTemplate.update("UPDATE service_requests SET mechanic_id = NULL WHERE mechanic_id = ?", id);
        jdbcTemplate.update("UPDATE job_updates SET mechanic_id = ? WHERE mechanic_id = ?", currentUser.getId(), id);
        jdbcTemplate.update("UPDATE reviews SET mechanic_id = NULL WHERE mechanic_id = ?", id);
        jdbcTemplate.update("UPDATE payments SET confirmed_by = NULL WHERE confirmed_by = ?", id);
        jdbcTemplate.update("UPDATE pickup_otps SET verified_by = NULL WHERE verified_by = ?", id);
        jdbcTemplate.update("DELETE FROM notifications WHERE user_id = ?", id);
        jdbcTemplate.update("DELETE FROM addresses WHERE user_id = ?", id);
        jdbcTemplate.update("UPDATE cars SET user_id = NULL WHERE user_id = ?", id);
        jdbcTemplate.update("UPDATE visual_faults SET user_id = NULL WHERE user_id = ?", id);

        userRepository.delete(mechanic);
        return ResponseEntity.ok().build();
    }

    @PutMapping("/services/{id}/assign")
    public ResponseEntity<ServiceRequest> assignMechanic(
            @PathVariable Long id,
            @Valid @RequestBody AssignMechanicRequest request) {
        return ResponseEntity.ok(workflowService.assignMechanic(id, request.getMechanicId()));
    }

    @PostMapping("/requests/{id}/regenerate-otp")
    public ResponseEntity<PickupOtpDtos.OtpStatusSummaryDto> regenerateOtp(
            @PathVariable Long id,
            @RequestBody(required = false) PickupOtpDtos.RescheduleRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        String note = payload != null ? payload.getNote() : null;
        return ResponseEntity.ok(pickupOtpService.regenerateOtpByAdmin(id, currentUser.getId(), note));
    }

    @PostMapping("/requests/{id}/reschedule")
    public ResponseEntity<ServiceRequest> reschedulePickupDelivery(
            @PathVariable Long id,
            @RequestBody(required = false) PickupOtpDtos.RescheduleRequest payload,
            @AuthenticationPrincipal CustomUserDetails currentUser) {
        return ResponseEntity.ok(workflowService.rescheduleByAdmin(id, currentUser.getId(), payload));
    }

    @GetMapping("/requests/{id}/otp-audit")
    public List<OtpAuditLog> getOtpAuditLogs(@PathVariable Long id) {
        return pickupOtpService.getAuditTrail(id);
    }

    private String csvEscape(String s) {
        if (s == null) return "";
        String escaped = s.replace("\"", "\"\"");
        return "\"" + escaped + "\"";
    }
}
