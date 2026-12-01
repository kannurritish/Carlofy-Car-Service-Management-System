package com.carlofy.backend.service;

import com.carlofy.backend.dto.ServicePackageViewDto;
import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ResourceNotFoundException;
import com.carlofy.backend.model.*;
import com.carlofy.backend.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ServiceCatalogService {

    private final ServiceCategoryRepository categoryRepository;
    private final ServicePackageRepository packageRepository;
    private final PackagePricingRepository pricingRepository;
    private final CarRepository carRepository;
    private final CarBrandRepository brandRepository;
    private final CarModelRepository modelRepository;

    public List<ServiceCategory> getActiveCategories() {
        return categoryRepository.findByActiveTrueOrderByDisplayOrderAscIdAsc();
    }

    public List<ServicePackageViewDto> getActivePackagesForCategory(Long categoryId, Long vehicleId) {
        if (!categoryRepository.existsById(categoryId)) {
            throw new ResourceNotFoundException("Service category not found: " + categoryId);
        }
        Car vehicle = vehicleId != null
                ? carRepository.findById(vehicleId).orElse(null)
                : null;

        return packageRepository.findActiveByCategoryId(categoryId).stream()
                .map(pkg -> toViewDto(pkg, vehicle))
                .collect(Collectors.toList());
    }

    public Map<String, Object> searchCatalog(String query, Long vehicleId) {
        String q = query != null ? query.trim().toLowerCase() : "";
        Car vehicle = vehicleId != null
                ? carRepository.findById(vehicleId).orElse(null)
                : null;

        List<ServiceCategory> matchingCategories = categoryRepository.findByActiveTrueOrderByDisplayOrderAscIdAsc()
                .stream()
                .filter(c -> q.isEmpty() || c.getName().toLowerCase().contains(q)
                        || (c.getTag() != null && c.getTag().toLowerCase().contains(q)))
                .collect(Collectors.toList());

        List<ServicePackageViewDto> matchingPackages = packageRepository.findAllActiveWithCategory()
                .stream()
                .filter(p -> q.isEmpty()
                        || p.getName().toLowerCase().contains(q)
                        || (p.getDescription() != null && p.getDescription().toLowerCase().contains(q))
                        || (p.getFilterTag() != null && p.getFilterTag().toLowerCase().contains(q))
                        || (p.getCategory() != null && p.getCategory().getName().toLowerCase().contains(q)))
                .map(p -> toViewDto(p, vehicle))
                .collect(Collectors.toList());

        return Map.of(
                "categories", matchingCategories,
                "packages", matchingPackages
        );
    }

    public ServicePackageViewDto toViewDto(ServicePackage pkg, Car vehicle) {
        PriceResolution resolution = resolvePrice(pkg, vehicle);
        return ServicePackageViewDto.from(pkg, resolution.offerPrice(), resolution.originalPrice(), resolution.perVehicleApplied());
    }

    public record PriceResolution(double offerPrice, double originalPrice, boolean perVehicleApplied) {}

    public PriceResolution resolvePrice(ServicePackage pkg, Car vehicle) {
        double baseOffer = pkg.getOfferPrice() != null ? pkg.getOfferPrice() : 0.0;
        double baseOriginal = pkg.getOriginalPrice() != null ? pkg.getOriginalPrice() : baseOffer;

        if (vehicle == null) {
            return new PriceResolution(baseOffer, baseOriginal, false);
        }

        List<PackagePricing> rules = pricingRepository.findByServicePackageId(pkg.getId());
        if (rules.isEmpty()) {
            return new PriceResolution(baseOffer, baseOriginal, false);
        }

        Long brandId = vehicle.getCarBrand() != null ? vehicle.getCarBrand().getId() : null;
        if (brandId == null && StringUtils.hasText(vehicle.getBrand())) {
            brandId = brandRepository.findByNameIgnoreCase(vehicle.getBrand().trim())
                    .map(CarBrand::getId).orElse(null);
        }

        Long modelId = vehicle.getCarModel() != null ? vehicle.getCarModel().getId() : null;
        if (modelId == null && brandId != null && StringUtils.hasText(vehicle.getModel())) {
            modelId = modelRepository.findByBrandIdAndNameIgnoreCase(brandId, vehicle.getModel().trim())
                    .map(CarModel::getId).orElse(null);
        }

        String fuel = StringUtils.hasText(vehicle.getFuelType()) ? vehicle.getFuelType().trim().toUpperCase() : null;

        Double matchedPrice = findMatchingRulePrice(rules, brandId, modelId, fuel);
        if (matchedPrice == null) {
            return new PriceResolution(baseOffer, baseOriginal, false);
        }

        double ratio = baseOffer > 0 ? (baseOriginal / baseOffer) : 1.25;
        double scaledOriginal = Math.max(matchedPrice, Math.round(matchedPrice * ratio));
        return new PriceResolution(matchedPrice, scaledOriginal, true);
    }

    private Double findMatchingRulePrice(List<PackagePricing> rules, Long brandId, Long modelId, String fuel) {
        // 1. Exact model + fuel
        if (modelId != null && fuel != null) {
            for (PackagePricing r : rules) {
                if (r.getModel() != null && r.getModel().getId().equals(modelId)
                        && fuel.equalsIgnoreCase(r.getFuelType())) {
                    return r.getPrice();
                }
            }
        }
        // 2. Exact model, any fuel
        if (modelId != null) {
            for (PackagePricing r : rules) {
                if (r.getModel() != null && r.getModel().getId().equals(modelId)
                        && !StringUtils.hasText(r.getFuelType())) {
                    return r.getPrice();
                }
            }
        }
        // 3. Brand + fuel
        if (brandId != null && fuel != null) {
            for (PackagePricing r : rules) {
                if (r.getModel() == null && r.getBrand() != null && r.getBrand().getId().equals(brandId)
                        && fuel.equalsIgnoreCase(r.getFuelType())) {
                    return r.getPrice();
                }
            }
        }
        // 4. Brand, any fuel
        if (brandId != null) {
            for (PackagePricing r : rules) {
                if (r.getModel() == null && r.getBrand() != null && r.getBrand().getId().equals(brandId)
                        && !StringUtils.hasText(r.getFuelType())) {
                    return r.getPrice();
                }
            }
        }
        // 5. Fuel-type only override
        if (fuel != null) {
            for (PackagePricing r : rules) {
                if (r.getModel() == null && r.getBrand() == null
                        && fuel.equalsIgnoreCase(r.getFuelType())) {
                    return r.getPrice();
                }
            }
        }
        return null;
    }

    // --- Admin Catalog Management ---

    @Transactional
    public ServiceCategory createOrUpdateCategory(Long id, ServiceCategory input) {
        if (!StringUtils.hasText(input.getName())) {
            throw new BadRequestException("Category name is required.");
        }
        ServiceCategory cat = id != null
                ? categoryRepository.findById(id)
                        .orElseThrow(() -> new ResourceNotFoundException("Category not found: " + id))
                : new ServiceCategory();

        cat.setName(input.getName().trim());
        cat.setIconUrl(StringUtils.hasText(input.getIconUrl())
                ? input.getIconUrl().trim()
                : "/assets/categories/car-services.svg");
        cat.setTag(StringUtils.hasText(input.getTag()) ? input.getTag().trim() : null);
        cat.setDisplayOrder(input.getDisplayOrder() != null ? input.getDisplayOrder() : 0);
        cat.setActive(input.getActive() != null ? input.getActive() : true);
        return categoryRepository.save(cat);
    }

    @Transactional
    public ServicePackage savePackage(Long id, Long categoryId, ServicePackage input, List<String> inclusionItems) {
        if (!StringUtils.hasText(input.getName())) {
            throw new BadRequestException("Package name is required.");
        }
        if (input.getOfferPrice() == null || input.getOfferPrice() < 0) {
            throw new BadRequestException("Offer price must be >= 0.");
        }
        if (input.getOriginalPrice() == null || input.getOriginalPrice() < input.getOfferPrice()) {
            input.setOriginalPrice(input.getOfferPrice());
        }

        ServiceCategory category = categoryRepository.findById(categoryId)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found: " + categoryId));

        ServicePackage pkg = id != null
                ? packageRepository.findById(id)
                        .orElseThrow(() -> new ResourceNotFoundException("Package not found: " + id))
                : new ServicePackage();

        pkg.setCategory(category);
        pkg.setName(input.getName().trim());
        pkg.setDescription(input.getDescription());
        pkg.setFilterTag(StringUtils.hasText(input.getFilterTag()) ? input.getFilterTag().trim() : null);
        pkg.setImageUrl(StringUtils.hasText(input.getImageUrl())
                ? input.getImageUrl().trim()
                : "/assets/packages/periodic.svg");
        pkg.setIntervalKm(input.getIntervalKm());
        pkg.setIntervalMonths(input.getIntervalMonths());
        pkg.setDurationHours(input.getDurationHours());
        pkg.setWarrantyText(input.getWarrantyText());
        pkg.setServicesCount(input.getServicesCount());
        pkg.setOriginalPrice(input.getOriginalPrice());
        pkg.setOfferPrice(input.getOfferPrice());
        pkg.setIsRecommended(Boolean.TRUE.equals(input.getIsRecommended()));
        pkg.setActive(input.getActive() != null ? input.getActive() : true);

        if (inclusionItems != null) {
            pkg.getInclusions().clear();
            for (String item : inclusionItems) {
                if (StringUtils.hasText(item)) {
                    pkg.getInclusions().add(PackageInclusion.builder()
                            .servicePackage(pkg)
                            .itemName(item.trim())
                            .build());
                }
            }
        }

        return packageRepository.save(pkg);
    }
}
