package com.carlofy.backend.model;

import com.carlofy.backend.dto.PaymentDtos;
import com.carlofy.backend.dto.PickupOtpDtos;
import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Entity
@Table(name = "service_requests")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ServiceRequest {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String serviceType;

    @Column(columnDefinition = "VARCHAR(40)")
    private String status;

    private LocalDate requestDate;
    private LocalDate bookingDate;
    private String bookingTime;

    @ManyToOne
    @JoinColumn(name = "slot_id")
    private ServiceSlot slot;

    @Column(name = "slot_date")
    private LocalDate slotDate;

    @ManyToOne
    @JoinColumn(name = "user_id")
    private User user;

    @ManyToOne
    @JoinColumn(name = "mechanic_id")
    private User mechanic;

    @ManyToOne
    @JoinColumn(name = "car_id")
    private Car car;

    private Double cost;
    private Double laborCost;
    private Double partsCost;

    private Double estimateAmount;
    private Double finalAmount;

    @Column(name = "payment_status", length = 32)
    private String paymentStatus;

    @Enumerated(EnumType.STRING)
    @Column(columnDefinition = "VARCHAR(32)")
    @Builder.Default
    private EstimateStatus estimateStatus = EstimateStatus.NONE;

    private LocalDateTime assignedAt;
    private LocalDateTime mechanicAcceptedAt;
    private LocalDateTime pickedUpAt;
    private LocalDateTime deliveredAt;

    @Column(name = "decline_reason", length = 500)
    private String declineReason;

    @Column(name = "customer_unavailable_reason", length = 500)
    private String customerUnavailableReason;

    @Builder.Default
    private Boolean faultVerified = false;

    @Column(columnDefinition = "TEXT")
    private String faultVerificationNotes;

    @Column(columnDefinition = "TEXT")
    private String technicianNotes;

    @Column(name = "customer_notes", columnDefinition = "TEXT")
    private String customerNotes;

    @Column(name = "dropoff_type", length = 32)
    private String dropoffType;

    @Column(name = "pickup_address", columnDefinition = "TEXT")
    private String pickupAddress;

    @Column(name = "pickup_required")
    @Builder.Default
    private Boolean pickupRequired = false;

    @Column(name = "pickup_address_id")
    private Long pickupAddressId;

    @Column(name = "delivery_address_id")
    private Long deliveryAddressId;

    @Column(name = "pickup_address_snapshot", columnDefinition = "TEXT")
    private String pickupAddressSnapshot;

    @Column(name = "pickup_contact_name", length = 120)
    private String pickupContactName;

    @Column(name = "pickup_contact_phone", length = 30)
    private String pickupContactPhone;

    @Column(name = "pickup_instructions", columnDefinition = "TEXT")
    private String pickupInstructions;

    @Column(name = "pickup_latitude")
    private Double pickupLatitude;

    @Column(name = "pickup_longitude")
    private Double pickupLongitude;

    @Column(name = "delivery_address_snapshot", columnDefinition = "TEXT")
    private String deliveryAddressSnapshot;

    @Column(name = "delivery_contact_name", length = 120)
    private String deliveryContactName;

    @Column(name = "delivery_contact_phone", length = 30)
    private String deliveryContactPhone;

    @Column(name = "delivery_instructions", columnDefinition = "TEXT")
    private String deliveryInstructions;

    @Column(name = "delivery_latitude")
    private Double deliveryLatitude;

    @Column(name = "delivery_longitude")
    private Double deliveryLongitude;

    @Column(name = "reschedule_count", nullable = false)
    @Builder.Default
    private Integer rescheduleCount = 0;

    @Column(name = "rebooked_from_request_id")
    private Long rebookedFromRequestId;

    private Integer healthImpact; // Score from -20 to 20

    @OneToMany(mappedBy = "serviceRequest", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<ServiceRequestItem> items;

    @OneToOne(mappedBy = "serviceRequest", cascade = CascadeType.ALL, orphanRemoval = true)
    private LogisticsRequest logistics;

    @OneToMany(mappedBy = "serviceRequest", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<RepairProof> repairProofs;

    @JsonIgnore
    @OneToMany(mappedBy = "serviceRequest", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<JobUpdate> jobUpdates;

    @OneToOne(mappedBy = "serviceRequest", cascade = CascadeType.ALL, orphanRemoval = true)
    private Review review;

    @Transient
    private PickupOtpDtos.OtpStatusSummaryDto otpSummary;

    @Transient
    private PaymentDtos.PaymentSummaryDto paymentSummary;

    @Transient
    private Boolean paymentOverdue;

    public enum EstimateStatus {
        NONE,
        PENDING,
        APPROVED,
        REJECTED
    }
}
