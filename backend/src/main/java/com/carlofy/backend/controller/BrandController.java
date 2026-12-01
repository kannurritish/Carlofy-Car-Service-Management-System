package com.carlofy.backend.controller;

import com.carlofy.backend.exception.BadRequestException;
import com.carlofy.backend.exception.ResourceNotFoundException;
import com.carlofy.backend.model.CarBrand;
import com.carlofy.backend.model.CarModel;
import com.carlofy.backend.repository.CarBrandRepository;
import com.carlofy.backend.repository.CarModelRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/brands")
@RequiredArgsConstructor
public class BrandController {

    private final CarBrandRepository brandRepository;
    private final CarModelRepository modelRepository;

    @GetMapping
    public List<CarBrand> getAllBrands(@RequestParam(required = false) String q) {
        List<CarBrand> all = brandRepository.findAllByOrderByIdAsc();
        if (!StringUtils.hasText(q)) {
            return all;
        }
        String needle = q.trim().toLowerCase();
        return all.stream()
                .filter(b -> b.getName().toLowerCase().contains(needle))
                .collect(Collectors.toList());
    }

    @GetMapping("/{id}/models")
    public List<CarModel> getModelsByBrand(@PathVariable Long id, @RequestParam(required = false) String q) {
        if (!brandRepository.existsById(id)) {
            throw new ResourceNotFoundException("Car brand not found: " + id);
        }
        List<CarModel> models = modelRepository.findByBrandIdOrderByIdAsc(id);
        if (!StringUtils.hasText(q)) {
            return models;
        }
        String needle = q.trim().toLowerCase();
        return models.stream()
                .filter(m -> m.getName().toLowerCase().contains(needle))
                .collect(Collectors.toList());
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public CarBrand createBrand(@RequestBody Map<String, String> payload) {
        String name = payload.get("name");
        String logoUrl = payload.get("logoUrl");
        if (!StringUtils.hasText(name) || !StringUtils.hasText(logoUrl)) {
            throw new BadRequestException("Brand name and logoUrl are required.");
        }
        if (brandRepository.findByNameIgnoreCase(name.trim()).isPresent()) {
            throw new BadRequestException("Brand already exists.");
        }
        return brandRepository.save(CarBrand.builder()
                .name(name.trim())
                .logoUrl(logoUrl.trim())
                .build());
    }

    @PostMapping("/{id}/models")
    @PreAuthorize("hasRole('ADMIN')")
    public CarModel createModel(@PathVariable Long id, @RequestBody Map<String, String> payload) {
        CarBrand brand = brandRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Car brand not found: " + id));
        String name = payload.get("name");
        String imageUrl = payload.get("imageUrl");
        if (!StringUtils.hasText(name) || !StringUtils.hasText(imageUrl)) {
            throw new BadRequestException("Model name and imageUrl are required.");
        }
        if (modelRepository.findByBrandIdAndNameIgnoreCase(id, name.trim()).isPresent()) {
            throw new BadRequestException("Model already exists for this brand.");
        }
        return modelRepository.save(CarModel.builder()
                .brand(brand)
                .name(name.trim())
                .imageUrl(imageUrl.trim())
                .build());
    }
}
