package com.carlofy.backend.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "job_updates")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class JobUpdate {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "request_id", nullable = false)
    private ServiceRequest serviceRequest;

    @ManyToOne
    @JoinColumn(name = "mechanic_id", nullable = false)
    private User mechanic;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String note;

    @Column(columnDefinition = "TEXT")
    private String mediaUrl;

    @Column(name = "status_at_update", columnDefinition = "VARCHAR(40)", nullable = false)
    private String statusAtUpdate;

    @Column(nullable = false)
    private LocalDateTime createdAt;
}
