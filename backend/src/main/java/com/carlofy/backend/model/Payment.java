package com.carlofy.backend.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(
    name = "payments",
    indexes = @Index(name = "idx_payments_status_created", columnList = "status, created_at"),
    uniqueConstraints = @UniqueConstraint(name = "uk_payments_upi_reference", columnNames = "upi_reference")
)
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Payment {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "request_id")
    private ServiceRequest serviceRequest;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sos_request_id")
    private SosRequest sosRequest;

    @Column(nullable = false)
    private Double amount;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, columnDefinition = "VARCHAR(32)")
    @Builder.Default
    private PaymentMethod method = PaymentMethod.OTHER_UPI;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, columnDefinition = "VARCHAR(32)")
    @Builder.Default
    private PaymentStatus status = PaymentStatus.PENDING;

    @Column(name = "upi_reference", length = 120)
    private String upiReference;

    @Column(name = "customer_marked_paid", nullable = false)
    @Builder.Default
    private Boolean customerMarkedPaid = false;

    @Column(name = "customer_marked_paid_at")
    private LocalDateTime customerMarkedPaidAt;

    @Column(name = "requested_at")
    private LocalDateTime requestedAt;

    @Column(name = "paid_claimed_at")
    private LocalDateTime paidClaimedAt;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "confirmed_by")
    private User confirmedBy;

    @Column(name = "confirmed_at")
    private LocalDateTime confirmedAt;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @PrePersist
    public void onCreate() {
        if (createdAt == null) createdAt = LocalDateTime.now();
        if (method == null) method = PaymentMethod.OTHER_UPI;
        if (status == null) status = PaymentStatus.PENDING;
        if (customerMarkedPaid == null) customerMarkedPaid = false;
    }

    public enum PaymentMethod {
        PHONEPE,
        PAYTM,
        GPAY,
        BHIM,
        OTHER_UPI,
        CASH
    }

    public enum PaymentStatus {
        PENDING,
        REQUESTED,
        AWAITING_CONFIRMATION,
        PAID
    }
}
