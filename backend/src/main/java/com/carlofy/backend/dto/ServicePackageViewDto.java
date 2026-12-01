package com.carlofy.backend.dto;

import com.carlofy.backend.model.PackageInclusion;
import com.carlofy.backend.model.ServicePackage;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.stream.Collectors;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ServicePackageViewDto {
    private Long id;
    private Long categoryId;
    private String categoryName;
    private String name;
    private String description;
    private String filterTag;
    private String imageUrl;
    private Integer intervalKm;
    private Integer intervalMonths;
    private Double durationHours;
    private String warrantyText;
    private Integer servicesCount;
    private Double originalPrice;
    private Double offerPrice;
    private Integer discountPercent;
    private Boolean isRecommended;
    private Boolean active;
    private Boolean perVehiclePricingApplied;
    private List<String> inclusions;

    public static ServicePackageViewDto from(ServicePackage pkg, double resolvedOfferPrice, double resolvedOriginalPrice, boolean perVehicle) {
        double safeOriginal = Math.max(resolvedOriginalPrice, resolvedOfferPrice);
        int discount = safeOriginal > 0
                ? (int) Math.round(((safeOriginal - resolvedOfferPrice) / safeOriginal) * 100.0)
                : 0;
        return ServicePackageViewDto.builder()
                .id(pkg.getId())
                .categoryId(pkg.getCategory() != null ? pkg.getCategory().getId() : null)
                .categoryName(pkg.getCategory() != null ? pkg.getCategory().getName() : null)
                .name(pkg.getName())
                .description(pkg.getDescription())
                .filterTag(pkg.getFilterTag())
                .imageUrl(pkg.getImageUrl())
                .intervalKm(pkg.getIntervalKm())
                .intervalMonths(pkg.getIntervalMonths())
                .durationHours(pkg.getDurationHours())
                .warrantyText(pkg.getWarrantyText())
                .servicesCount(pkg.getServicesCount())
                .originalPrice(Math.round(safeOriginal * 100.0) / 100.0)
                .offerPrice(Math.round(resolvedOfferPrice * 100.0) / 100.0)
                .discountPercent(Math.max(0, discount))
                .isRecommended(pkg.getIsRecommended())
                .active(pkg.getActive())
                .perVehiclePricingApplied(perVehicle)
                .inclusions(pkg.getInclusions() != null
                        ? pkg.getInclusions().stream().map(PackageInclusion::getItemName).collect(Collectors.toList())
                        : List.of())
                .build();
    }
}
