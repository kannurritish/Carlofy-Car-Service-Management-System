package com.carlofy.backend.repository;

import com.carlofy.backend.model.PackageInclusion;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PackageInclusionRepository extends JpaRepository<PackageInclusion, Long> {
    List<PackageInclusion> findByServicePackageId(Long packageId);
}
