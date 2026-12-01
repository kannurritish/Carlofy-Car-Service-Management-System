package com.carlofy.backend.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(
    name = "reschedule_history",
    indexes = @Index(name = "idx_rh_request_at", columnList = "request_id, rescheduled_at")
)
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RescheduleHistory {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "request_id", nullable = false)
    private ServiceRequest serviceRequest;

    @Column(name = "old_date")
    private LocalDate oldDate;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "old_slot_id")
    private ServiceSlot oldSlot;

    @Column(name = "new_date", nullable = false)
    private LocalDate newDate;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "new_slot_id", nullable = false)
    private ServiceSlot newSlot;

    @Column(name = "old_pickup_address_id")
    private Long oldPickupAddressId;

    @Column(name = "new_pickup_address_id")
    private Long newPickupAddressId;

    @Column(name = "old_delivery_address_id")
    private Long oldDeliveryAddressId;

    @Column(name = "new_delivery_address_id")
    private Long newDeliveryAddressId;

    @Column(length = 500)
    private String reason;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "rescheduled_by", nullable = false)
    private User rescheduledBy;

    @Column(name = "rescheduled_at", nullable = false)
    private LocalDateTime rescheduledAt;

    @PrePersist
    public void onCreate() {
        if (rescheduledAt == null) rescheduledAt = LocalDateTime.now();
    }
}
