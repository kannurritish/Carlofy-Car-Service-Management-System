package com.carlofy.backend.controller;

import com.carlofy.backend.dto.AuthResponse;
import com.carlofy.backend.dto.LoginRequest;
import com.carlofy.backend.dto.RegisterRequest;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ForbiddenException;
import com.carlofy.backend.model.PasswordResetRequest;
import com.carlofy.backend.model.User;
import com.carlofy.backend.repository.PasswordResetRequestRepository;
import com.carlofy.backend.repository.UserRepository;
import com.carlofy.backend.security.CustomUserDetails;
import com.carlofy.backend.security.JwtTokenProvider;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private static final Pattern EMAIL_PATTERN =
            Pattern.compile("^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$");
    private static final int MAX_RESET_REQUESTS_PER_HOUR = 5;
    private static final long ONE_HOUR_MS = 60L * 60L * 1000L;
    private final Map<String, Deque<Long>> forgotPasswordIpBuckets = new ConcurrentHashMap<>();

    private final AuthenticationManager authenticationManager;
    private final UserRepository userRepository;
    private final PasswordResetRequestRepository passwordResetRequestRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider tokenProvider;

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
    public ResponseEntity<?> forgotPassword(
            @RequestBody Map<String, String> request,
            HttpServletRequest httpRequest
    ) {
        String rawEmail = request != null ? request.get("email") : null;
        if (!StringUtils.hasText(rawEmail) || !EMAIL_PATTERN.matcher(rawEmail.trim()).matches()) {
            throw new BadRequestException("Please enter a valid email address.");
        }

        String clientIp = resolveClientIp(httpRequest);
        if (!allowForgotPasswordRequest(clientIp)) {
            return ResponseEntity.status(429).body(Map.of(
                    "message", "Too many password reset requests. Please try again later."
            ));
        }

        String normalizedEmail = rawEmail.trim().toLowerCase(Locale.ROOT);
        User user = userRepository.findByEmail(normalizedEmail).orElse(null);

        if (user != null && user.getRole() == User.Role.CUSTOMER) {
            boolean alreadyPending = passwordResetRequestRepository
                    .existsByCustomerIdAndStatus(user.getId(), "pending");
            if (!alreadyPending) {
                passwordResetRequestRepository.save(PasswordResetRequest.builder()
                        .customer(user)
                        .email(user.getEmail())
                        .status("pending")
                        .createdAt(LocalDateTime.now())
                        .build());
            }
        }

        return ResponseEntity.ok(Map.of(
                "message", "If this email is registered, your request has been sent to the admin"
        ));
    }

    private boolean allowForgotPasswordRequest(String ip) {
        long now = System.currentTimeMillis();
        Deque<Long> timestamps = forgotPasswordIpBuckets.computeIfAbsent(ip, k -> new ArrayDeque<>());
        synchronized (timestamps) {
            while (!timestamps.isEmpty() && now - timestamps.peekFirst() > ONE_HOUR_MS) {
                timestamps.pollFirst();
            }
            if (timestamps.size() >= MAX_RESET_REQUESTS_PER_HOUR) {
                return false;
            }
            timestamps.addLast(now);
            return true;
        }
    }

    private String resolveClientIp(HttpServletRequest req) {
        String forwarded = req.getHeader("X-Forwarded-For");
        if (StringUtils.hasText(forwarded)) {
            return forwarded.split(",")[0].trim();
        }
        return req.getRemoteAddr() != null ? req.getRemoteAddr() : "unknown";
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

        if (!StringUtils.hasText(currentPassword) || !passwordEncoder.matches(currentPassword, user.getPassword())) {
            throw new BadRequestException("Current password is incorrect.");
        }

        user.setPassword(passwordEncoder.encode(newPassword));
        user.setMustChangePassword(false);
        return ResponseEntity.ok(AuthResponse.UserDto.fromUser(userRepository.save(user)));
    }
}
