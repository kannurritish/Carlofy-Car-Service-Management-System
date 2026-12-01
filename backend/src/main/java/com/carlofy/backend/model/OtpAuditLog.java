package com.carlofy.backend.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(
    name = "otp_audit_logs",
    indexes = @Index(name = "idx_otp_audit_request", columnList = "request_id, created_at")
)
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OtpAuditLog {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "request_id", nullable = false)
    private Long requestId;

    @Column(name = "otp_id")
    private Long otpId;

    @Column(name = "otp_type", nullable = false, length = 20)
    private String otpType;

    @Column(name = "event_type", nullable = false, length = 30)
    private String eventType; // CREATED, SENT, VERIFIED, FAILED, EXPIRED, LOCKED, INVALIDATED

    @Column(name = "actor_id")
    private Long actorId;

    @Column(name = "actor_role", length = 32)
    private String actorRole;

    @Column(length = 500)
    private String details;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @PrePersist
    public void onCreate() {
        if (createdAt == null) createdAt = LocalDateTime.now();
    }
}
