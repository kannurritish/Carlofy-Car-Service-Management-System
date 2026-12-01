package com.carlofy.backend.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;

import java.util.ArrayList;
import java.util.List;

@Entity
@Table(
    name = "service_packages",
    uniqueConstraints = @UniqueConstraint(name = "uk_service_packages_cat_name", columnNames = {"category_id", "name"})
)
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ServicePackage {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "category_id", nullable = false)
    private ServiceCategory category;

    @Column(nullable = false, length = 160)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "filter_tag", length = 80)
    private String filterTag;

    @Column(name = "image_url", nullable = false, length = 500)
    private String imageUrl;

    @Column(name = "interval_km")
    private Integer intervalKm;

    @Column(name = "interval_months")
    private Integer intervalMonths;

    @Column(name = "duration_hours")
    private Double durationHours;

    @Column(name = "warranty_text", length = 160)
    private String warrantyText;

    @Column(name = "services_count")
    private Integer servicesCount;

    @Column(name = "original_price", nullable = false)
    private Double originalPrice;

    @Column(name = "offer_price", nullable = false)
    private Double offerPrice;

    @Column(name = "is_recommended", nullable = false)
    @Builder.Default
    private Boolean isRecommended = false;

    @Column(nullable = false)
    @Builder.Default
    private Boolean active = true;

    @JsonIgnore
    @OneToMany(mappedBy = "servicePackage", cascade = CascadeType.ALL, orphanRemoval = true)
    @Builder.Default
    private List<PackageInclusion> inclusions = new ArrayList<>();

    @Transient
    public Long getCategoryId() {
        return category != null ? category.getId() : null;
    }

    @Transient
    public String getCategoryName() {
        return category != null ? category.getName() : null;
    }
}
