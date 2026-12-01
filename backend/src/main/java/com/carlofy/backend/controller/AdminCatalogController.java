package com.carlofy.backend.controller;

import com.carlofy.backend.dto.ServicePackageViewDto;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ResourceNotFoundException;
import com.carlofy.backend.model.*;
import com.carlofy.backend.repository.*;
import com.carlofy.backend.service.ServiceCatalogService;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/admin/catalog")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminCatalogController {

    private final ServiceCategoryRepository categoryRepository;
    private final ServicePackageRepository packageRepository;
    private final PackagePricingRepository pricingRepository;
    private final CarBrandRepository brandRepository;
    private final CarModelRepository modelRepository;
    private final ServiceCatalogService catalogService;

    @GetMapping("/categories")
    public List<ServiceCategory> getAllCategories() {
        return categoryRepository.findAllByOrderByDisplayOrderAscIdAsc();
    }

    @PostMapping("/categories")
    public ServiceCategory createCategory(@RequestBody ServiceCategory category) {
        return catalogService.createOrUpdateCategory(null, category);
    }

    @PutMapping("/categories/{id}")
    public ServiceCategory updateCategory(@PathVariable Long id, @RequestBody ServiceCategory category) {
        return catalogService.createOrUpdateCategory(id, category);
    }

    @PatchMapping("/categories/{id}/toggle")
    public ServiceCategory toggleCategory(@PathVariable Long id) {
        ServiceCategory cat = categoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found: " + id));
        cat.setActive(!Boolean.TRUE.equals(cat.getActive()));
        return categoryRepository.save(cat);
    }

    @GetMapping("/categories/{id}/packages")
    public List<ServicePackageViewDto> getPackagesForCategory(@PathVariable Long id) {
        return packageRepository.findAllByCategoryId(id).stream()
                .map(p -> ServicePackageViewDto.from(p, p.getOfferPrice(), p.getOriginalPrice(), false))
                .collect(Collectors.toList());
    }

    @PostMapping("/packages")
    public ServicePackageViewDto createPackage(@RequestBody PackagePayload payload) {
        if (payload.getCategoryId() == null) {
            throw new BadRequestException("categoryId is required.");
        }
        ServicePackage pkg = toEntity(payload);
        ServicePackage saved = catalogService.savePackage(null, payload.getCategoryId(), pkg, payload.getInclusions());
        return ServicePackageViewDto.from(saved, saved.getOfferPrice(), saved.getOriginalPrice(), false);
    }

    @PutMapping("/packages/{id}")
    public ServicePackageViewDto updatePackage(@PathVariable Long id, @RequestBody PackagePayload payload) {
        ServicePackage existing = packageRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Package not found: " + id));
        Long categoryId = payload.getCategoryId() != null ? payload.getCategoryId() : existing.getCategory().getId();
        ServicePackage pkg = toEntity(payload);
        ServicePackage saved = catalogService.savePackage(id, categoryId, pkg, payload.getInclusions());
        return ServicePackageViewDto.from(saved, saved.getOfferPrice(), saved.getOriginalPrice(), false);
    }

    @PatchMapping("/packages/{id}/toggle")
    public ServicePackageViewDto togglePackage(@PathVariable Long id) {
        ServicePackage pkg = packageRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Package not found: " + id));
        pkg.setActive(!Boolean.TRUE.equals(pkg.getActive()));
        ServicePackage saved = packageRepository.save(pkg);
        return ServicePackageViewDto.from(saved, saved.getOfferPrice(), saved.getOriginalPrice(), false);
    }

    @GetMapping("/packages/{id}/pricing")
    public List<PackagePricing> getPackagePricing(@PathVariable Long id) {
        return pricingRepository.findByServicePackageId(id);
    }

    @PostMapping("/packages/{id}/pricing")
    public PackagePricing addPackagePricing(@PathVariable Long id, @RequestBody PricingRulePayload payload) {
        ServicePackage pkg = packageRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Package not found: " + id));
        if (payload.getPrice() == null || payload.getPrice() < 0) {
            throw new BadRequestException("Valid price is required.");
        }
        CarBrand brand = payload.getBrandId() != null
                ? brandRepository.findById(payload.getBrandId())
                        .orElseThrow(() -> new ResourceNotFoundException("Brand not found"))
                : null;
        CarModel model = payload.getModelId() != null
                ? modelRepository.findById(payload.getModelId())
                        .orElseThrow(() -> new ResourceNotFoundException("Model not found"))
                : null;

        PackagePricing rule = PackagePricing.builder()
                .servicePackage(pkg)
                .brand(brand)
                .model(model)
                .fuelType(StringUtils.hasText(payload.getFuelType()) ? payload.getFuelType().trim().toUpperCase() : null)
                .price(payload.getPrice())
                .build();

        return pricingRepository.save(rule);
    }

    @DeleteMapping("/pricing/{pricingId}")
    public ResponseEntity<?> deletePackagePricing(@PathVariable Long pricingId) {
        if (!pricingRepository.existsById(pricingId)) {
            throw new ResourceNotFoundException("Pricing rule not found: " + pricingId);
        }
        pricingRepository.deleteById(pricingId);
        return ResponseEntity.ok().build();
    }

    private ServicePackage toEntity(PackagePayload payload) {
        return ServicePackage.builder()
                .name(payload.getName())
                .description(payload.getDescription())
                .filterTag(payload.getFilterTag())
                .imageUrl(payload.getImageUrl())
                .intervalKm(payload.getIntervalKm())
                .intervalMonths(payload.getIntervalMonths())
                .durationHours(payload.getDurationHours())
                .warrantyText(payload.getWarrantyText())
                .servicesCount(payload.getServicesCount())
                .originalPrice(payload.getOriginalPrice())
                .offerPrice(payload.getOfferPrice())
                .isRecommended(payload.getIsRecommended())
                .active(payload.getActive())
                .build();
    }

    @Data
    public static class PackagePayload {
        private Long categoryId;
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
        private Boolean isRecommended;
        private Boolean active;
        private List<String> inclusions;
    }

    @Data
    public static class PricingRulePayload {
        private Long brandId;
        private Long modelId;
        private String fuelType;
        private Double price;
    }
}
