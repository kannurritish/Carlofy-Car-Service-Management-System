package com.carlofy.backend.model;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "support_settings")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SupportSettings {
    @Id
    private Long id;

    @Column(nullable = false, length = 40)
    private String phone;

    @Column(nullable = false, length = 160)
    private String email;

    @Column(nullable = false, length = 500)
    private String address;

    @Column(name = "working_hours", nullable = false, length = 200)
    private String workingHours;

    @Column(name = "callbacks_enabled", nullable = false)
    @Builder.Default
    private Boolean callbacksEnabled = true;
}
