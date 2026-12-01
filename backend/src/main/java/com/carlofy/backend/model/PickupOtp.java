package com.carlofy.backend.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(
    name = "pickup_otps",
    indexes = @Index(name = "idx_pickup_otps_req_type", columnList = "request_id, type, created_at")
)
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PickupOtp {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "request_id", nullable = false)
    private ServiceRequest serviceRequest;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, columnDefinition = "VARCHAR(20)")
    private OtpType type;

    @JsonIgnore
    @Column(name = "otp_hash", nullable = false, length = 255)
    private String otpHash;

    @JsonIgnore
    @Column(name = "customer_otp_encrypted", length = 512)
    private String customerOtpEncrypted;

    @Column(name = "expires_at", nullable = false)
    private LocalDateTime expiresAt;

    @Column(nullable = false)
    @Builder.Default
    private Integer attempts = 0;

    @Column(name = "max_attempts", nullable = false)
    @Builder.Default
    private Integer maxAttempts = 5;

    @Column(nullable = false)
    @Builder.Default
    private Boolean verified = false;

    @Column(nullable = false)
    @Builder.Default
    private Boolean invalidated = false;

    @Column(name = "verified_at")
    private LocalDateTime verifiedAt;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "verified_by")
    private User verifiedBy;

    @Column(name = "last_sent_at")
    private LocalDateTime lastSentAt;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @PrePersist
    public void onCreate() {
        if (createdAt == null) createdAt = LocalDateTime.now();
        if (attempts == null) attempts = 0;
        if (maxAttempts == null) maxAttempts = 5;
        if (verified == null) verified = false;
        if (invalidated == null) invalidated = false;
    }

    public enum OtpType {
        PICKUP,
        DELIVERY
    }
}
