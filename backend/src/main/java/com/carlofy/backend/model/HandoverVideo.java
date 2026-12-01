package com.carlofy.backend.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "handover_videos")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class HandoverVideo {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "request_id", nullable = false)
    private ServiceRequest serviceRequest;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private HandoverLeg leg;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "mechanic_id", nullable = false)
    private User mechanic;

    @Column(name = "file_url", nullable = false, columnDefinition = "TEXT")
    private String fileUrl;

    @Column(name = "duration_seconds", nullable = false)
    private Integer durationSeconds;

    @Column(name = "file_size", nullable = false)
    private Long fileSize;

    @Column(name = "recorded_at", nullable = false)
    private LocalDateTime recordedAt;

    private Double latitude;
    private Double longitude;

    @Column(name = "distance_warning", nullable = false)
    @Builder.Default
    private Boolean distanceWarning = false;

    @Column(name = "distance_meters")
    private Double distanceMeters;

    @Column(name = "attempt_no", nullable = false)
    @Builder.Default
    private Integer attemptNo = 1;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    @Builder.Default
    private VideoStatus status = VideoStatus.PENDING_VERIFICATION;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    public enum VideoStatus {
        PENDING_VERIFICATION,
        APPROVED,
        REJECTED,
        CONFLICT,
        DISPUTED
    }
}
