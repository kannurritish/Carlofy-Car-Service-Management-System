package com.carlofy.backend.repository;

import com.carlofy.backend.model.PackagePricing;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PackagePricingRepository extends JpaRepository<PackagePricing, Long> {
    List<PackagePricing> findByServicePackageId(Long packageId);
}
