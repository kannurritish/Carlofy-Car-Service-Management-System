package com.carlofy.backend.controller;

import com.carlofy.backend.dto.ServicePackageViewDto;
import com.carlofy.backend.model.ServiceCategory;
import com.carlofy.backend.service.ServiceCatalogService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/service-categories")
@RequiredArgsConstructor
public class ServiceCategoryController {

    private final ServiceCatalogService catalogService;

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public List<ServiceCategory> getActiveCategories() {
        return catalogService.getActiveCategories();
    }

    @GetMapping("/{id}/packages")
    @PreAuthorize("isAuthenticated()")
    public List<ServicePackageViewDto> getCategoryPackages(
            @PathVariable Long id,
            @RequestParam(required = false) Long vehicleId) {
        return catalogService.getActivePackagesForCategory(id, vehicleId);
    }

    @GetMapping("/search")
    @PreAuthorize("isAuthenticated()")
    public Map<String, Object> searchCatalog(
            @RequestParam(defaultValue = "") String q,
            @RequestParam(required = false) Long vehicleId) {
        return catalogService.searchCatalog(q, vehicleId);
    }
}
