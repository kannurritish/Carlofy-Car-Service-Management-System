package com.carlofy.backend.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "addresses")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Address {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false, length = 60)
    private String label;

    @Column(name = "contact_name", nullable = false, length = 120)
    private String contactName;

    @Column(name = "contact_phone", nullable = false, length = 30)
    private String contactPhone;

    @Column(nullable = false, length = 120)
    private String house;

    @Column(nullable = false, length = 200)
    private String street;

    @Column(nullable = false, length = 160)
    private String area;

    @Column(length = 200)
    private String landmark;

    @Column(nullable = false, length = 100)
    private String city;

    @Column(nullable = false, length = 100)
    private String state;

    @Column(nullable = false, length = 10)
    private String pincode;

    private Double latitude;
    private Double longitude;

    @Column(columnDefinition = "TEXT")
    private String instructions;

    @Column(name = "is_default", nullable = false)
    @Builder.Default
    private Boolean isDefault = false;

    @JsonIgnore
    @Column(nullable = false)
    @Builder.Default
    private Boolean archived = false;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @PrePersist
    public void onCreate() {
        if (createdAt == null) {
            createdAt = LocalDateTime.now();
        }
        if (isDefault == null) {
            isDefault = false;
        }
        if (archived == null) {
            archived = false;
        }
    }

    /** Formats a human-readable multi-part address string for snapshots and cards. */
    @Transient
    public String formatFullAddress() {
        List<String> parts = new ArrayList<>();
        if (house != null && !house.isBlank()) parts.add(house.trim());
        if (street != null && !street.isBlank()) parts.add(street.trim());
        if (area != null && !area.isBlank()) parts.add(area.trim());
        if (landmark != null && !landmark.isBlank()) parts.add("Near " + landmark.trim());
        String cityState = ((city != null ? city.trim() : "") + (state != null && !state.isBlank() ? ", " + state.trim() : "")).trim();
        if (!cityState.isEmpty()) {
            parts.add(pincode != null && !pincode.isBlank() ? cityState + " - " + pincode.trim() : cityState);
        } else if (pincode != null && !pincode.isBlank()) {
            parts.add(pincode.trim());
        }
        return String.join(", ", parts);
    }
}
