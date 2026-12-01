package com.carlofy.backend.service;

import com.carlofy.backend.dto.AdminUserDtos;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ResourceNotFoundException;
import com.carlofy.backend.model.*;
import com.carlofy.backend.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class AdminUserService {

    private static final Pattern EMAIL_PATTERN =
            Pattern.compile("^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$");
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final AdminAuditLogRepository auditLogRepository;
    private final CarRepository carRepository;
    private final AddressRepository addressRepository;
    private final ServiceRepository serviceRepository;
    private final PasswordEncoder passwordEncoder;
    private final EmailService emailService;

    @Transactional(readOnly = true)
    public AdminUserDtos.UserSummaryCountsDto getSummaryCounts() {
        return AdminUserDtos.UserSummaryCountsDto.builder()
                .totalUsers(userRepository.countByStatusNot(User.UserStatus.DELETED))
                .customers(userRepository.countByRoleAndStatusNot(User.Role.CUSTOMER, User.UserStatus.DELETED))
                .mechanics(userRepository.countByRoleAndStatusNot(User.Role.MECHANIC, User.UserStatus.DELETED))
                .admins(userRepository.countByRoleAndStatusNot(User.Role.ADMIN, User.UserStatus.DELETED))
                .activeUsers(userRepository.countByStatus(User.UserStatus.ACTIVE))
                .blockedUsers(userRepository.countByStatus(User.UserStatus.BLOCKED))
                .pendingUsers(userRepository.countByStatus(User.UserStatus.PENDING))
                .build();
    }

    @Transactional(readOnly = true)
    public AdminUserDtos.AdminUserListResponse listUsers(
            String search,
            String roleStr,
            String statusStr,
            int page,
            int size,
            String sortKey) {
        String normalizedSearch = StringUtils.hasText(search) ? search.trim() : null;
        User.Role role = parseOptionalRole(roleStr);
        User.UserStatus status = parseOptionalStatus(statusStr);
        Sort sort = buildSort(sortKey);

        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));
        Pageable pageable = PageRequest.of(safePage, safeSize, sort);

        Page<User> result = userRepository.searchAdminUsers(normalizedSearch, role, status, pageable);

        return AdminUserDtos.AdminUserListResponse.builder()
                .summary(getSummaryCounts())
                .users(result.getContent().stream().map(this::toRowDto).toList())
                .page(result.getNumber())
                .size(result.getSize())
                .totalElements(result.getTotalElements())
                .totalPages(result.getTotalPages())
                .build();
    }

    @Transactional(readOnly = true)
    public List<AdminUserDtos.AdminUserRowDto> exportUsers(
            String search,
            String roleStr,
            String statusStr,
            String sortKey) {
        String normalizedSearch = StringUtils.hasText(search) ? search.trim() : null;
        User.Role role = parseOptionalRole(roleStr);
        User.UserStatus status = parseOptionalStatus(statusStr);
        Sort sort = buildSort(sortKey);

        return userRepository.searchAdminUsersList(normalizedSearch, role, status, sort).stream()
                .map(this::toRowDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public AdminUserDtos.AdminUserDetailDto getUserDetails(Long targetUserId) {
        User user = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + targetUserId));

        List<AdminUserDtos.VehicleSummaryDto> vehicles = new ArrayList<>();
        List<AdminUserDtos.AddressSummaryDto> addresses = new ArrayList<>();
        List<AdminUserDtos.ServiceRequestSummaryDto> customerRequests = new ArrayList<>();
        long totalCustomerRequests = 0;
        long completedCustomerRequests = 0;
        double totalSpent = 0.0;

        if (user.getRole() == User.Role.CUSTOMER) {
            vehicles = carRepository.findByUser(user).stream()
                    .map(c -> AdminUserDtos.VehicleSummaryDto.builder()
                            .id(c.getId())
                            .brand(c.getBrand())
                            .model(c.getModel())
                            .number(c.getNumber())
                            .fuelType(c.getFuelType())
                            .transmission(c.getTransmission())
                            .mileage(c.getMileage())
                            .purchaseDate(c.getPurchaseDate())
                            .build())
                    .toList();

            addresses = addressRepository.findByUserIdAndArchivedFalseOrderByIsDefaultDescCreatedAtDesc(user.getId()).stream()
                    .map(a -> AdminUserDtos.AddressSummaryDto.builder()
                            .id(a.getId())
                            .label(a.getLabel())
                            .fullAddress(formatAddress(a))
                            .city(a.getCity())
                            .state(a.getState())
                            .pincode(a.getPincode())
                            .contactPhone(a.getContactPhone())
                            .isDefault(a.getIsDefault())
                            .build())
                    .toList();

            List<ServiceRequest> reqs = serviceRepository.findByUser(user);
            totalCustomerRequests = reqs.size();
            completedCustomerRequests = reqs.stream()
                    .filter(r -> "COMPLETED".equals(r.getStatus()) || "CLOSED".equals(r.getStatus()))
                    .count();
            totalSpent = reqs.stream()
                    .filter(r -> "PAID".equalsIgnoreCase(r.getPaymentStatus()))
                    .mapToDouble(r -> r.getFinalAmount() != null ? r.getFinalAmount()
                            : (r.getEstimateAmount() != null ? r.getEstimateAmount()
                            : (r.getCost() != null ? r.getCost() : 0.0)))
                    .sum();
            customerRequests = reqs.stream().map(this::toServiceSummary).toList();
        }

        long assignedJobsCount = 0;
        long completedJobsCount = 0;
        List<AdminUserDtos.ServiceRequestSummaryDto> mechanicJobs = new ArrayList<>();
        if (user.getRole() == User.Role.MECHANIC) {
            List<ServiceRequest> mReqs = serviceRepository.findByMechanicId(user.getId());
            assignedJobsCount = mReqs.size();
            completedJobsCount = mReqs.stream()
                    .filter(r -> "COMPLETED".equals(r.getStatus()) || "CLOSED".equals(r.getStatus()) || "DELIVERED".equals(r.getStatus()))
                    .count();
            mechanicJobs = mReqs.stream().map(this::toServiceSummary).toList();
        }

        List<AdminUserDtos.AuditLogDto> auditLogs = auditLogRepository.findByTargetUserIdOrderByCreatedAtDesc(user.getId()).stream()
                .map(log -> AdminUserDtos.AuditLogDto.builder()
                        .id(log.getId())
                        .adminName(log.getAdmin() != null ? log.getAdmin().getName() : "System")
                        .adminEmail(log.getAdmin() != null ? log.getAdmin().getEmail() : null)
                        .action(log.getAction().name())
                        .details(log.getDetails())
                        .createdAt(log.getCreatedAt())
                        .build())
                .toList();

        return AdminUserDtos.AdminUserDetailDto.builder()
                .user(toRowDto(user))
                .vehicles(vehicles)
                .addresses(addresses)
                .serviceRequests(customerRequests)
                .totalRequests(totalCustomerRequests)
                .completedRequests(completedCustomerRequests)
                .totalSpent(Math.round(totalSpent * 100.0) / 100.0)
                .assignedJobsCount(assignedJobsCount)
                .completedJobsCount(completedJobsCount)
                .mechanicJobs(mechanicJobs)
                .auditLogs(auditLogs)
                .build();
    }

    @Transactional
    public AdminUserDtos.CreateAdminUserResponse createUser(
            Long adminId,
            AdminUserDtos.CreateAdminUserRequest req) {
        User admin = getAdminOrThrow(adminId);

        String name = req.getName() != null ? req.getName().trim() : "";
        String email = req.getEmail() != null ? req.getEmail().trim().toLowerCase(Locale.ENGLISH) : "";
        String phone = normalizeAndValidatePhone(req.getPhone());

        if (!StringUtils.hasText(name)) {
            throw new BadRequestException("Full name is required.");
        }
        if (!EMAIL_PATTERN.matcher(email).matches()) {
            throw new BadRequestException("Please enter a valid email address.");
        }
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new BadRequestException("Email is already registered to another user.");
        }
        if (phone != null && userRepository.existsByPhone(phone)) {
            throw new BadRequestException("Phone number is already registered to another user.");
        }

        User.Role role = parseRequiredRole(req.getRole());
        String mode = StringUtils.hasText(req.getPasswordMode())
                ? req.getPasswordMode().trim().toUpperCase(Locale.ENGLISH)
                : "TEMP_PASSWORD";

        boolean isSetLinkMode = "SET_LINK".equals(mode);
        String issuedTempPassword = null;
        String rawPasswordToEncode;

        if (isSetLinkMode) {
            rawPasswordToEncode = generateStrongTempPassword();
        } else {
            if (StringUtils.hasText(req.getTemporaryPassword())) {
                if (!isValidStrongPassword(req.getTemporaryPassword())) {
                    throw new BadRequestException("Temporary password must be at least 8 characters with uppercase, lowercase, digit, and special character.");
                }
                issuedTempPassword = req.getTemporaryPassword();
            } else {
                issuedTempPassword = generateStrongTempPassword();
            }
            rawPasswordToEncode = issuedTempPassword;
        }

        String setupOtp = isSetLinkMode ? String.format("%06d", RANDOM.nextInt(999999)) : null;

        User newUser = User.builder()
                .name(name)
                .email(email)
                .phone(phone)
                .password(passwordEncoder.encode(rawPasswordToEncode))
                .role(role)
                .status(isSetLinkMode ? User.UserStatus.PENDING : User.UserStatus.ACTIVE)
                .mustChangePassword(true)
                .createdBy(adminId)
                .createdAt(LocalDateTime.now())
                .approvalStatus(User.ApprovalStatus.APPROVED)
                .availability(req.getAvailability() != null ? req.getAvailability() : true)
                .specialization(role == User.Role.MECHANIC ? req.getSpecialization() : null)
                .experienceYears(role == User.Role.MECHANIC ? req.getExperienceYears() : null)
                .resetPasswordOtp(setupOtp)
                .resetPasswordOtpExpiry(isSetLinkMode ? LocalDateTime.now().plusHours(24) : null)
                .build();

        User saved = userRepository.save(newUser);

        boolean linkSent = false;
        if (isSetLinkMode && setupOtp != null) {
            linkSent = sendSetPasswordEmailSafely(saved.getEmail(), setupOtp, "Account Setup");
        }

        recordAudit(
                admin,
                saved,
                AdminAuditLog.AuditAction.CREATE,
                String.format("Created user as %s (%s mode).", role.name(), isSetLinkMode ? "Set-Password Link" : "Temporary Password")
        );

        return AdminUserDtos.CreateAdminUserResponse.builder()
                .user(toRowDto(saved))
                .temporaryPassword(issuedTempPassword)
                .setPasswordLinkSent(linkSent)
                .message(isSetLinkMode
                        ? "User invited with pending activation & set-password code."
                        : "User created with temporary password (must change on next login).")
                .build();
    }

    @Transactional
    public AdminUserDtos.AdminUserRowDto updateUser(
            Long adminId,
            Long targetUserId,
            AdminUserDtos.UpdateAdminUserRequest req) {
        User admin = getAdminOrThrow(adminId);
        User target = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + targetUserId));

        if (target.getStatus() == User.UserStatus.DELETED) {
            throw new BadRequestException("Cannot edit a deleted user.");
        }

        String name = req.getName() != null ? req.getName().trim() : "";
        if (!StringUtils.hasText(name)) {
            throw new BadRequestException("Name cannot be empty.");
        }

        String phone = normalizeAndValidatePhone(req.getPhone());
        if (phone != null && userRepository.existsByPhoneAndIdNot(phone, targetUserId)) {
            throw new BadRequestException("Phone number is already registered to another user.");
        }

        User.Role oldRole = target.getRole();
        User.Role newRole = StringUtils.hasText(req.getRole()) ? parseRequiredRole(req.getRole()) : oldRole;

        if (newRole != oldRole) {
            if (target.getId().equals(adminId)) {
                throw new BadRequestException("You cannot demote or change your own administrator role.");
            }
            if (oldRole == User.Role.ADMIN && target.getStatus() == User.UserStatus.ACTIVE) {
                long activeAdmins = userRepository.countByRoleAndStatus(User.Role.ADMIN, User.UserStatus.ACTIVE);
                if (activeAdmins <= 1) {
                    throw new BadRequestException("Cannot demote the last remaining active administrator.");
                }
            }
            target.setRole(newRole);
            if (newRole == User.Role.MECHANIC && target.getApprovalStatus() == null) {
                target.setApprovalStatus(User.ApprovalStatus.APPROVED);
            }
            recordAudit(admin, target, AdminAuditLog.AuditAction.ROLE_CHANGE,
                    "Changed role from " + oldRole.name() + " to " + newRole.name() + ".");
        }

        target.setName(name);
        target.setPhone(phone);

        if (newRole == User.Role.MECHANIC) {
            target.setSpecialization(req.getSpecialization());
            target.setExperienceYears(req.getExperienceYears());
            if (req.getAvailability() != null) {
                target.setAvailability(req.getAvailability());
            }
            if (StringUtils.hasText(req.getApprovalStatus())) {
                try {
                    target.setApprovalStatus(User.ApprovalStatus.valueOf(req.getApprovalStatus().trim().toUpperCase(Locale.ENGLISH)));
                } catch (IllegalArgumentException e) {
                    throw new BadRequestException("Invalid approval status.");
                }
            }
        }

        User saved = userRepository.save(target);
        recordAudit(admin, saved, AdminAuditLog.AuditAction.EDIT, "Updated user profile details.");
        return toRowDto(saved);
    }

    @Transactional
    public AdminUserDtos.BlockUserResponse blockUser(
            Long adminId,
            Long targetUserId,
            AdminUserDtos.BlockUserRequest payload) {
        User admin = getAdminOrThrow(adminId);
        User target = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + targetUserId));

        if (target.getId().equals(adminId)) {
            throw new BadRequestException("You cannot block your own account.");
        }
        if (target.getStatus() == User.UserStatus.DELETED) {
            throw new BadRequestException("Cannot block a deleted user.");
        }
        if (target.getRole() == User.Role.ADMIN && target.getStatus() == User.UserStatus.ACTIVE) {
            long activeAdmins = userRepository.countByRoleAndStatus(User.Role.ADMIN, User.UserStatus.ACTIVE);
            if (activeAdmins <= 1) {
                throw new BadRequestException("Cannot block the last remaining active administrator.");
            }
        }

        String reason = payload != null && StringUtils.hasText(payload.getReason())
                ? payload.getReason().trim()
                : "";
        if (!StringUtils.hasText(reason)) {
            throw new BadRequestException("A reason is required to block a user.");
        }

        target.setStatus(User.UserStatus.BLOCKED);
        target.setBlockedReason(reason);
        if (target.getRole() == User.Role.MECHANIC) {
            target.setApprovalStatus(User.ApprovalStatus.SUSPENDED);
        }
        User saved = userRepository.save(target);

        List<AdminUserDtos.ServiceRequestSummaryDto> openAssignedJobs = new ArrayList<>();
        String warning = null;
        if (saved.getRole() == User.Role.MECHANIC) {
            openAssignedJobs = serviceRepository.findByMechanicId(saved.getId()).stream()
                    .filter(r -> !isClosedOrCancelled(r.getStatus()))
                    .map(this::toServiceSummary)
                    .toList();
            if (!openAssignedJobs.isEmpty()) {
                warning = "Warning: This mechanic still has " + openAssignedJobs.size()
                        + " open assigned job(s). Please reassign them from Service Requests.";
            }
        }

        recordAudit(admin, saved, AdminAuditLog.AuditAction.BLOCK, "Blocked user. Reason: " + reason);

        return AdminUserDtos.BlockUserResponse.builder()
                .user(toRowDto(saved))
                .warning(warning)
                .openAssignedJobs(openAssignedJobs)
                .build();
    }

    @Transactional
    public AdminUserDtos.AdminUserRowDto unblockUser(Long adminId, Long targetUserId) {
        User admin = getAdminOrThrow(adminId);
        User target = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + targetUserId));

        if (target.getStatus() == User.UserStatus.DELETED) {
            throw new BadRequestException("Cannot unblock a deleted user.");
        }

        target.setStatus(User.UserStatus.ACTIVE);
        target.setBlockedReason(null);
        if (target.getRole() == User.Role.MECHANIC && target.getApprovalStatus() == User.ApprovalStatus.SUSPENDED) {
            target.setApprovalStatus(User.ApprovalStatus.APPROVED);
        }
        User saved = userRepository.save(target);

        recordAudit(admin, saved, AdminAuditLog.AuditAction.UNBLOCK, "Unblocked user account.");
        return toRowDto(saved);
    }

    @Transactional
    public AdminUserDtos.ResetPasswordAdminResponse resetPassword(
            Long adminId,
            Long targetUserId,
            AdminUserDtos.ResetPasswordAdminRequest payload) {
        User admin = getAdminOrThrow(adminId);
        User target = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + targetUserId));

        if (target.getStatus() == User.UserStatus.DELETED) {
            throw new BadRequestException("Cannot reset password for a deleted user.");
        }

        String mode = payload != null && StringUtils.hasText(payload.getMode())
                ? payload.getMode().trim().toUpperCase(Locale.ENGLISH)
                : "TEMP_PASSWORD";

        if ("RESET_LINK".equals(mode)) {
            String otp = String.format("%06d", RANDOM.nextInt(999999));
            target.setResetPasswordOtp(otp);
            target.setResetPasswordOtpExpiry(LocalDateTime.now().plusHours(24));
            target.setMustChangePassword(true);
            userRepository.save(target);

            boolean sent = sendSetPasswordEmailSafely(target.getEmail(), otp, "Password Reset");
            recordAudit(admin, target, AdminAuditLog.AuditAction.RESET_PASSWORD,
                    "Issued password reset verification link/OTP (must change password on login).");

            return AdminUserDtos.ResetPasswordAdminResponse.builder()
                    .temporaryPassword(null)
                    .resetLinkSent(sent)
                    .message("Password reset instructions dispatched; user will change password on next login.")
                    .build();
        }

        String tempPassword;
        if (payload != null && StringUtils.hasText(payload.getTemporaryPassword())) {
            if (!isValidStrongPassword(payload.getTemporaryPassword())) {
                throw new BadRequestException("Temporary password must be at least 8 characters with uppercase, lowercase, digit, and special character.");
            }
            tempPassword = payload.getTemporaryPassword();
        } else {
            tempPassword = generateStrongTempPassword();
        }

        target.setPassword(passwordEncoder.encode(tempPassword));
        target.setMustChangePassword(true);
        target.setResetPasswordOtp(null);
        target.setResetPasswordOtpExpiry(null);
        userRepository.save(target);

        recordAudit(admin, target, AdminAuditLog.AuditAction.RESET_PASSWORD,
                "Generated temporary password and forced password change on next login.");

        return AdminUserDtos.ResetPasswordAdminResponse.builder()
                .temporaryPassword(tempPassword)
                .resetLinkSent(false)
                .message("Temporary password generated. User will be required to change password on next login.")
                .build();
    }

    @Transactional
    public void softDeleteUser(Long adminId, Long targetUserId) {
        User admin = getAdminOrThrow(adminId);
        User target = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + targetUserId));

        if (target.getId().equals(adminId)) {
            throw new BadRequestException("You cannot delete your own administrator account.");
        }
        if (target.getStatus() == User.UserStatus.DELETED) {
            return;
        }
        if (target.getRole() == User.Role.ADMIN && target.getStatus() == User.UserStatus.ACTIVE) {
            long activeAdmins = userRepository.countByRoleAndStatus(User.Role.ADMIN, User.UserStatus.ACTIVE);
            if (activeAdmins <= 1) {
                throw new BadRequestException("Cannot delete the last remaining active administrator.");
            }
        }

        long activeRequestsAsCustomer = serviceRepository.findByUser(target).stream()
                .filter(r -> !isClosedOrCancelled(r.getStatus()))
                .count();
        long activeRequestsAsMechanic = target.getRole() == User.Role.MECHANIC
                ? serviceRepository.findByMechanicId(target.getId()).stream()
                        .filter(r -> !isClosedOrCancelled(r.getStatus()))
                        .count()
                : 0;

        if (activeRequestsAsCustomer + activeRequestsAsMechanic > 0) {
            throw new BadRequestException(
                    "Cannot delete user with active (unclosed) service requests. Block the user instead or close/reassign open requests first.");
        }

        target.setStatus(User.UserStatus.DELETED);
        target.setDeletedAt(LocalDateTime.now());
        if (target.getRole() == User.Role.MECHANIC) {
            target.setApprovalStatus(User.ApprovalStatus.SUSPENDED);
        }
        userRepository.save(target);

        recordAudit(admin, target, AdminAuditLog.AuditAction.DELETE,
                "Soft-deleted user (records preserved; status set to DELETED).");
    }

    private User getAdminOrThrow(Long adminId) {
        return userRepository.findById(adminId)
                .orElseThrow(() -> new ResourceNotFoundException("Acting admin user not found: " + adminId));
    }

    private void recordAudit(User admin, User target, AdminAuditLog.AuditAction action, String details) {
        auditLogRepository.save(AdminAuditLog.builder()
                .admin(admin)
                .targetUser(target)
                .action(action)
                .details(details)
                .createdAt(LocalDateTime.now())
                .build());
    }

    private boolean sendSetPasswordEmailSafely(String email, String otp, String label) {
        try {
            emailService.sendOtpEmail(email, otp);
            return true;
        } catch (Exception ex) {
            System.out.printf("[DEV ADMIN USER %s] To %s | Verification OTP = %s%n",
                    label.toUpperCase(Locale.ENGLISH), email, otp);
            return false;
        }
    }

    private String normalizeAndValidatePhone(String rawPhone) {
        if (!StringUtils.hasText(rawPhone)) {
            return null;
        }
        String trimmed = rawPhone.trim();
        String digits = trimmed.replaceAll("[^0-9]", "");
        if (digits.length() < 10 || digits.length() > 15) {
            throw new BadRequestException("Phone number must contain 10 to 15 digits.");
        }
        return trimmed;
    }

    private boolean isValidStrongPassword(String password) {
        if (password == null || password.length() < 8) return false;
        boolean hasUpper = false, hasLower = false, hasDigit = false, hasSpecial = false;
        String specialChars = "!@#$%^&*(),.?\":{}|<>_-";
        for (char c : password.toCharArray()) {
            if (Character.isUpperCase(c)) hasUpper = true;
            else if (Character.isLowerCase(c)) hasLower = true;
            else if (Character.isDigit(c)) hasDigit = true;
            else if (specialChars.indexOf(c) != -1) hasSpecial = true;
        }
        return hasUpper && hasLower && hasDigit && hasSpecial;
    }

    private String generateStrongTempPassword() {
        String uppers = "ABCDEFGHJKLMNPQRSTUVWXYZ";
        String lowers = "abcdefghijkmnopqrstuvwxyz";
        String digits = "23456789";
        String specials = "@#$%&*";
        String all = uppers + lowers + digits + specials;
        StringBuilder sb = new StringBuilder();
        sb.append(uppers.charAt(RANDOM.nextInt(uppers.length())));
        sb.append(lowers.charAt(RANDOM.nextInt(lowers.length())));
        sb.append(digits.charAt(RANDOM.nextInt(digits.length())));
        sb.append(specials.charAt(RANDOM.nextInt(specials.length())));
        for (int i = 0; i < 8; i++) {
            sb.append(all.charAt(RANDOM.nextInt(all.length())));
        }
        return sb.toString();
    }

    private User.Role parseOptionalRole(String raw) {
        if (!StringUtils.hasText(raw) || "ALL".equalsIgnoreCase(raw.trim())) {
            return null;
        }
        return parseRequiredRole(raw);
    }

    private User.Role parseRequiredRole(String raw) {
        try {
            return User.Role.valueOf(raw.trim().toUpperCase(Locale.ENGLISH));
        } catch (IllegalArgumentException e) {
            throw new BadRequestException("Invalid role. Must be CUSTOMER, MECHANIC, or ADMIN.");
        }
    }

    private User.UserStatus parseOptionalStatus(String raw) {
        if (!StringUtils.hasText(raw) || "ALL".equalsIgnoreCase(raw.trim())) {
            return null;
        }
        try {
            return User.UserStatus.valueOf(raw.trim().toUpperCase(Locale.ENGLISH));
        } catch (IllegalArgumentException e) {
            throw new BadRequestException("Invalid status. Must be ACTIVE, BLOCKED, or PENDING.");
        }
    }

    private Sort buildSort(String sortKey) {
        if ("name".equalsIgnoreCase(sortKey)) {
            return Sort.by(Sort.Order.asc("name"), Sort.Order.desc("id"));
        }
        return Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"));
    }

    private boolean isClosedOrCancelled(String status) {
        return "CLOSED".equals(status) || "CANCELLED".equals(status);
    }

    private String formatAddress(Address a) {
        List<String> parts = new ArrayList<>();
        if (StringUtils.hasText(a.getHouse())) parts.add(a.getHouse());
        if (StringUtils.hasText(a.getStreet())) parts.add(a.getStreet());
        if (StringUtils.hasText(a.getArea())) parts.add(a.getArea());
        if (StringUtils.hasText(a.getCity())) parts.add(a.getCity());
        if (StringUtils.hasText(a.getState())) parts.add(a.getState());
        if (StringUtils.hasText(a.getPincode())) parts.add(a.getPincode());
        return String.join(", ", parts);
    }

    private AdminUserDtos.ServiceRequestSummaryDto toServiceSummary(ServiceRequest sr) {
        String vehicle = sr.getCar() != null
                ? (sr.getCar().getBrand() + " " + sr.getCar().getModel() + " (" + sr.getCar().getNumber() + ")").trim()
                : "Vehicle";
        Double amt = sr.getFinalAmount() != null ? sr.getFinalAmount()
                : (sr.getEstimateAmount() != null ? sr.getEstimateAmount() : sr.getCost());
        return AdminUserDtos.ServiceRequestSummaryDto.builder()
                .id(sr.getId())
                .serviceType(sr.getServiceType())
                .status(sr.getStatus())
                .paymentStatus(sr.getPaymentStatus())
                .bookingDate(sr.getBookingDate())
                .bookingTime(sr.getBookingTime())
                .vehicleLabel(vehicle)
                .customerName(sr.getUser() != null ? sr.getUser().getName() : null)
                .mechanicName(sr.getMechanic() != null ? sr.getMechanic().getName() : null)
                .amount(amt)
                .build();
    }

    public AdminUserDtos.AdminUserRowDto toRowDto(User u) {
        return AdminUserDtos.AdminUserRowDto.builder()
                .id(u.getId())
                .name(u.getName())
                .email(u.getEmail())
                .phone(u.getPhone())
                .profileImage(u.getProfileImage())
                .role(u.getRole() != null ? u.getRole().name() : null)
                .status(u.getStatus() != null ? u.getStatus().name() : User.UserStatus.ACTIVE.name())
                .blockedReason(u.getBlockedReason())
                .approvalStatus(u.getApprovalStatus() != null ? u.getApprovalStatus().name() : null)
                .specialization(u.getSpecialization())
                .experienceYears(u.getExperienceYears())
                .availability(u.getAvailability())
                .mustChangePassword(Boolean.TRUE.equals(u.getMustChangePassword()))
                .lastLoginAt(u.getLastLoginAt())
                .deletedAt(u.getDeletedAt())
                .createdAt(u.getCreatedAt())
                .createdBy(u.getCreatedBy())
                .build();
    }
}
