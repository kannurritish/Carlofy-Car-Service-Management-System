package com.carlofy.backend.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "payment_settings")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PaymentSettings {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "garage_upi_id", nullable = false, length = 120)
    private String garageUpiId;

    @Column(name = "garage_name", nullable = false, length = 120)
    private String garageName;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @PrePersist
    @PreUpdate
    public void onTouch() {
        updatedAt = LocalDateTime.now();
    }
}
