package com.carlofy.backend.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "users")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false)
    private String email;

    @JsonIgnore
    @Column(nullable = false)
    private String password;

    private String name;

    @Column(length = 30)
    private String phone;

    @Column(columnDefinition = "TEXT")
    private String profileImage;

    @JsonIgnore
    private String resetPasswordOtp;

    @JsonIgnore
    private LocalDateTime resetPasswordOtpExpiry;

    @Enumerated(EnumType.STRING)
    @Column(columnDefinition = "VARCHAR(32)", nullable = false)
    private Role role;

    // Mechanic-specific attributes
    private String specialization;
    private Integer experienceYears;

    @Builder.Default
    private Boolean availability = true;

    @Column(name = "is_available", nullable = false)
    @Builder.Default
    private Boolean isAvailable = true;

    @Column(name = "last_latitude")
    private Double lastLatitude;

    @Column(name = "last_longitude")
    private Double lastLongitude;

    @Column(name = "last_seen_at")
    private LocalDateTime lastSeenAt;

    @Enumerated(EnumType.STRING)
    @Column(columnDefinition = "VARCHAR(32)")
    @Builder.Default
    private ApprovalStatus approvalStatus = ApprovalStatus.APPROVED;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, columnDefinition = "VARCHAR(20)")
    @Builder.Default
    private UserStatus status = UserStatus.ACTIVE;

    @Column(name = "blocked_reason", length = 500)
    private String blockedReason;

    @Column(name = "last_login_at")
    private LocalDateTime lastLoginAt;

    @Column(name = "deleted_at")
    private LocalDateTime deletedAt;

    @Column(name = "must_change_password", nullable = false)
    @Builder.Default
    private Boolean mustChangePassword = false;

    @Column(name = "created_by")
    private Long createdBy;

    @Column(name = "created_at", nullable = false, columnDefinition = "TIMESTAMPTZ NOT NULL DEFAULT NOW()")
    private LocalDateTime createdAt;

    @PrePersist
    public void onCreate() {
        if (createdAt == null) createdAt = LocalDateTime.now();
        if (status == null) status = UserStatus.ACTIVE;
        if (approvalStatus == null) approvalStatus = ApprovalStatus.APPROVED;
        if (availability == null) availability = true;
        if (isAvailable == null) isAvailable = availability;
        if (mustChangePassword == null) mustChangePassword = false;
    }

    @PreUpdate
    public void onUpdate() {
        if (availability == null) availability = true;
        isAvailable = availability;
    }

    public enum Role {
        CUSTOMER,
        MECHANIC,
        ADMIN
    }

    public enum ApprovalStatus {
        PENDING,
        APPROVED,
        SUSPENDED
    }

    public enum UserStatus {
        ACTIVE,
        BLOCKED,
        PENDING,
        DELETED
    }
}
