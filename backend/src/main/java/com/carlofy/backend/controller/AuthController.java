package com.carlofy.backend.controller;

import com.carlofy.backend.dto.AuthResponse;
import com.carlofy.backend.dto.LoginRequest;
import com.carlofy.backend.dto.RegisterRequest;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ForbiddenException;
import com.carlofy.backend.model.User;
import com.carlofy.backend.repository.UserRepository;
import com.carlofy.backend.security.CustomUserDetails;
import com.carlofy.backend.security.JwtTokenProvider;
import com.carlofy.backend.service.EmailService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthenticationManager authenticationManager;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider tokenProvider;
    private final EmailService emailService;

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

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> authenticateUser(@Valid @RequestBody LoginRequest loginRequest) {
        User existing = userRepository.findByEmail(loginRequest.getEmail()).orElse(null);
        if (existing != null) {
            if (existing.getStatus() == User.UserStatus.DELETED) {
                throw new ForbiddenException("This account has been deleted.");
            }
            if (existing.getStatus() == User.UserStatus.BLOCKED) {
                String reason = existing.getBlockedReason() != null && !existing.getBlockedReason().isBlank()
                        ? ": " + existing.getBlockedReason()
                        : ". Please contact an administrator.";
                throw new ForbiddenException("Your account has been blocked" + reason);
            }
            if (existing.getStatus() == User.UserStatus.PENDING) {
                throw new ForbiddenException("Your account is pending activation. Please set your password or contact an administrator.");
            }
            if (existing.getRole() == User.Role.MECHANIC) {
                if (existing.getApprovalStatus() == User.ApprovalStatus.PENDING) {
                    throw new ForbiddenException("Your mechanic account is pending admin approval.");
                }
                if (existing.getApprovalStatus() == User.ApprovalStatus.SUSPENDED) {
                    throw new ForbiddenException("Your mechanic account has been suspended. Please contact an administrator.");
                }
            }
        }

        Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(
                        loginRequest.getEmail(),
                        loginRequest.getPassword()));

        SecurityContextHolder.getContext().setAuthentication(authentication);
        String jwt = tokenProvider.generateToken(authentication);

        User user = userRepository.findByEmail(loginRequest.getEmail()).orElseThrow();
        user.setLastLoginAt(LocalDateTime.now());
        user = userRepository.save(user);
        return ResponseEntity.ok(new AuthResponse(jwt, AuthResponse.UserDto.fromUser(user)));
    }

    @PostMapping("/register")
    public ResponseEntity<Map<String, Object>> registerUser(@Valid @RequestBody RegisterRequest registerRequest) {
        if (!isValidPassword(registerRequest.getPassword())) {
            throw new BadRequestException("Password must be at least 8 characters long and contain uppercase, lowercase, digits, and special characters.");
        }
        if (userRepository.existsByEmailIgnoreCase(registerRequest.getEmail())) {
            throw new BadRequestException("Email is already taken!");
        }
        String phone = registerRequest.getPhone() != null && !registerRequest.getPhone().isBlank()
                ? registerRequest.getPhone().trim()
                : null;
        if (phone != null && userRepository.existsByPhone(phone)) {
            throw new BadRequestException("Phone number is already registered to another user.");
        }

        User.Role requestedRole = registerRequest.getRole() != null ? registerRequest.getRole() : User.Role.CUSTOMER;
        if (requestedRole != User.Role.CUSTOMER) {
            throw new ForbiddenException("Public registration is restricted to customers. Mechanic accounts are created by an administrator.");
        }

        User user = User.builder()
                .email(registerRequest.getEmail().trim())
                .password(passwordEncoder.encode(registerRequest.getPassword()))
                .name(registerRequest.getName().trim())
                .phone(phone)
                .role(User.Role.CUSTOMER)
                .status(User.UserStatus.ACTIVE)
                .mustChangePassword(false)
                .availability(true)
                .approvalStatus(User.ApprovalStatus.APPROVED)
                .build();

        User saved = userRepository.save(user);

        return ResponseEntity.ok(Map.of(
                "message", "User registered successfully",
                "user", AuthResponse.UserDto.fromUser(saved)
        ));
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<?> forgotPassword(@RequestBody Map<String, String> request) {
        String email = request.get("email");

        User user = userRepository.findByEmail(email).orElse(null);
        if (user == null) {
            throw new BadRequestException("Account with this email does not exist.");
        }

        String otp = String.format("%06d", new java.util.Random().nextInt(999999));
        user.setResetPasswordOtp(otp);
        user.setResetPasswordOtpExpiry(java.time.LocalDateTime.now().plusSeconds(100));
        userRepository.save(user);

        try {
            emailService.sendOtpEmail(email, otp);
            return ResponseEntity.ok(Map.of("message", "OTP sent successfully"));
        } catch (Exception e) {
            String errName = e.getClass().getSimpleName();
            String errMsg = e.getMessage() != null ? e.getMessage() : "Email delivery failed";
            String causeMsg = e.getCause() != null ? e.getCause().getMessage() : null;
            System.err.println("Failed to send OTP to " + email + " | name=" + errName
                    + " | message=" + errMsg
                    + (causeMsg != null ? " | cause=" + causeMsg : ""));
            e.printStackTrace(System.err);

            boolean isProd = "true".equalsIgnoreCase(System.getenv("RENDER"))
                    || "production".equalsIgnoreCase(System.getenv("NODE_ENV"))
                    || "prod".equalsIgnoreCase(System.getenv("SPRING_PROFILES_ACTIVE"));

            if (!isProd) {
                return ResponseEntity.status(502).body(Map.of(
                        "message", "Failed to send OTP email. Please try again shortly.",
                        "debug", Map.of("name", errName, "message", errMsg)
                ));
            }
            return ResponseEntity.status(502).body(Map.of(
                    "message", "Failed to send OTP email. Please try again shortly."
            ));
        }
    }

    @PostMapping("/verify-otp")
    public ResponseEntity<?> verifyOtp(@RequestBody Map<String, String> request) {
        String email = request.get("email");
        String otp = request.get("otp");

        User user = userRepository.findByEmail(email).orElse(null);
        if (user == null || user.getResetPasswordOtp() == null || !user.getResetPasswordOtp().equals(otp)) {
            throw new BadRequestException("Invalid OTP");
        }

        if (user.getResetPasswordOtpExpiry().isBefore(java.time.LocalDateTime.now())) {
            throw new BadRequestException("OTP has expired");
        }

        return ResponseEntity.ok("OTP verified successfully");
    }

    @PostMapping("/reset-password")
    public ResponseEntity<?> resetPassword(@RequestBody Map<String, String> request) {
        String email = request.get("email");
        String otp = request.get("otp");
        String newPassword = request.get("password");

        User user = userRepository.findByEmail(email).orElse(null);
        if (user == null || user.getResetPasswordOtp() == null || !user.getResetPasswordOtp().equals(otp)) {
            throw new BadRequestException("Invalid verification session");
        }

        if (!isValidPassword(newPassword)) {
            throw new BadRequestException("Password must be at least 8 characters long and contain uppercase, lowercase, digits, and special characters.");
        }

        if (user.getResetPasswordOtpExpiry().isBefore(java.time.LocalDateTime.now())) {
            throw new BadRequestException("Verification expired");
        }

        user.setPassword(passwordEncoder.encode(newPassword));
        user.setResetPasswordOtp(null);
        user.setResetPasswordOtpExpiry(null);
        user.setMustChangePassword(false);
        if (user.getStatus() == User.UserStatus.PENDING) {
            user.setStatus(User.UserStatus.ACTIVE);
        }
        userRepository.save(user);

        return ResponseEntity.ok("Password reset successfully");
    }

    @PostMapping("/change-password")
    public ResponseEntity<AuthResponse.UserDto> changePassword(
            @AuthenticationPrincipal CustomUserDetails currentUser,
            @RequestBody Map<String, String> payload) {
        if (currentUser == null) {
            throw new ForbiddenException("Authentication required.");
        }
        String newPassword = payload.get("newPassword");
        String currentPassword = payload.get("currentPassword");
        if (!isValidPassword(newPassword)) {
            throw new BadRequestException("New password must be at least 8 characters long and contain uppercase, lowercase, digits, and special characters.");
        }

        User user = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new BadRequestException("User not found."));

        if (!Boolean.TRUE.equals(user.getMustChangePassword())) {
            if (currentPassword == null || !passwordEncoder.matches(currentPassword, user.getPassword())) {
                throw new BadRequestException("Current password is incorrect.");
            }
        } else if (currentPassword != null && !currentPassword.isBlank()
                && !passwordEncoder.matches(currentPassword, user.getPassword())) {
            throw new BadRequestException("Current password is incorrect.");
        }

        user.setPassword(passwordEncoder.encode(newPassword));
        user.setMustChangePassword(false);
        return ResponseEntity.ok(AuthResponse.UserDto.fromUser(userRepository.save(user)));
    }
}
