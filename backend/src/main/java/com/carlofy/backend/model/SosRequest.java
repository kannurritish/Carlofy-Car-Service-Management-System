package com.carlofy.backend.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(
    name = "sos_requests",
    indexes = {
        @Index(name = "idx_sos_requests_status_created", columnList = "status, created_at"),
        @Index(name = "idx_sos_requests_customer", columnList = "customer_id, created_at"),
        @Index(name = "idx_sos_requests_mechanic", columnList = "assigned_mechanic_id, status")
    }
)
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SosRequest {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "customer_id", nullable = false)
    private User customer;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "vehicle_id", nullable = false)
    private Car vehicle;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sos_service_id", nullable = false)
    private SosServiceEntity sosService;

    private Double latitude;
    private Double longitude;

    @Column(name = "address_text", nullable = false, columnDefinition = "TEXT")
    private String addressText;

    @Column(name = "contact_phone", nullable = false, length = 30)
    private String contactPhone;

    @Column(name = "callback_preference", nullable = false, length = 40)
    @Builder.Default
    private String callbackPreference = "15 mins";

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "extra_work_description", columnDefinition = "TEXT")
    private String extraWorkDescription;

    @Column(name = "extra_work_cost")
    @Builder.Default
    private Double extraWorkCost = 0.0;

    @Column(name = "extra_work_approved")
    private Boolean extraWorkApproved;

    @Column(name = "needs_towing", nullable = false)
    @Builder.Default
    private Boolean needsTowing = false;

    @Column(name = "needs_garage", nullable = false)
    @Builder.Default
    private Boolean needsGarage = false;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, columnDefinition = "VARCHAR(32)")
    @Builder.Default
    private SosStatus status = SosStatus.SOS_REQUESTED;

    @Column(name = "payment_status", length = 32)
    private String paymentStatus;

    @Column(name = "eta_minutes")
    private Integer etaMinutes;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assigned_mechanic_id")
    private User assignedMechanic;

    @Column(name = "assigned_at")
    private LocalDateTime assignedAt;

    @Column(name = "accepted_at")
    private LocalDateTime acceptedAt;

    @Column(name = "arrived_at")
    private LocalDateTime arrivedAt;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    @Column(name = "final_amount")
    private Double finalAmount;

    @Column(name = "converted_request_id")
    private Long convertedRequestId;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @PrePersist
    public void onCreate() {
        if (createdAt == null) createdAt = LocalDateTime.now();
        if (status == null) status = SosStatus.SOS_REQUESTED;
        if (callbackPreference == null || callbackPreference.isBlank()) callbackPreference = "15 mins";
        if (extraWorkCost == null) extraWorkCost = 0.0;
        if (needsTowing == null) needsTowing = false;
        if (needsGarage == null) needsGarage = false;
    }
}
