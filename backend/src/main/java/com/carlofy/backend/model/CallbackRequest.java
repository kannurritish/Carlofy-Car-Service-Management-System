package com.carlofy.backend.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "callback_requests")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CallbackRequest {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "customer_id", nullable = false)
    private User customer;

    @Column(nullable = false, length = 30)
    private String phone;

    @Column(name = "preferred_time", nullable = false, length = 120)
    private String preferredTime;

    @Column(length = 500)
    private String notes;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, columnDefinition = "VARCHAR(16)")
    @Builder.Default
    private CallbackStatus status = CallbackStatus.PENDING;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    @PrePersist
    public void onCreate() {
        if (createdAt == null) createdAt = LocalDateTime.now();
        if (status == null) status = CallbackStatus.PENDING;
    }

    public enum CallbackStatus {
        PENDING,
        DONE
    }
}
