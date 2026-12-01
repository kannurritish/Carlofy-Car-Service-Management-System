package com.carlofy.backend.config;

import com.carlofy.backend.model.User;
import com.carlofy.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

@Component
@RequiredArgsConstructor
public class AdminSeeder implements CommandLineRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.admin.seed-email:}")
    private String adminEmail;

    @Value("${app.admin.seed-password:}")
    private String adminPassword;

    @Override
    public void run(String... args) {
        if (!StringUtils.hasText(adminEmail) || !StringUtils.hasText(adminPassword)) {
            return;
        }
        String normalizedEmail = adminEmail.trim().toLowerCase();
        if (!userRepository.existsByEmail(normalizedEmail)) {
            User admin = User.builder()
                    .email(normalizedEmail)
                    .password(passwordEncoder.encode(adminPassword))
                    .name("System Admin")
                    .phone("0000000000")
                    .role(User.Role.ADMIN)
                    .approvalStatus(User.ApprovalStatus.APPROVED)
                    .availability(true)
                    .build();
            userRepository.save(admin);
            System.out.println(">>> ADMIN SEEDER: Admin account initialized for " + normalizedEmail);
        }
    }
}
