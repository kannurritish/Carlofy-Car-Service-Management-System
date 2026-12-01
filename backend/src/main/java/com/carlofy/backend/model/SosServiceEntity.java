package com.carlofy.backend.model;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "sos_services")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SosServiceEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 120)
    private String name;

    @Column(name = "icon_url", nullable = false, length = 255)
    @Builder.Default
    private String iconUrl = "sos";

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "base_price", nullable = false)
    @Builder.Default
    private Double basePrice = 499.0;

    @Column(name = "duration_text", length = 100)
    private String durationText;

    @Column(columnDefinition = "TEXT")
    private String inclusions;

    @Column(name = "available_from", nullable = false, length = 16)
    @Builder.Default
    private String availableFrom = "00:00";

    @Column(name = "available_to", nullable = false, length = 16)
    @Builder.Default
    private String availableTo = "23:59";

    @Column(nullable = false)
    @Builder.Default
    private Boolean active = true;

    @PrePersist
    public void onCreate() {
        if (iconUrl == null || iconUrl.isBlank()) iconUrl = "sos";
        if (basePrice == null) basePrice = 499.0;
        if (availableFrom == null || availableFrom.isBlank()) availableFrom = "00:00";
        if (availableTo == null || availableTo.isBlank()) availableTo = "23:59";
        if (active == null) active = true;
    }
}
