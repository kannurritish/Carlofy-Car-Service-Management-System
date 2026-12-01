package com.carlofy.backend.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "video_verifications", uniqueConstraints = {
        @UniqueConstraint(columnNames = {"video_id", "verifier_role"})
})
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class VideoVerification {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "video_id", nullable = false)
    private HandoverVideo handoverVideo;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "verifier_id", nullable = false)
    private User verifier;

    @Enumerated(EnumType.STRING)
    @Column(name = "verifier_role", nullable = false, length = 20)
    private VerifierRole verifierRole;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Decision decision;

    @Column(columnDefinition = "TEXT")
    private String reason;

    @Column(name = "decided_at", nullable = false)
    private LocalDateTime decidedAt;

    public enum VerifierRole {
        CUSTOMER,
        ADMIN
    }

    public enum Decision {
        APPROVED,
        REJECTED
    }
}
