package com.carlofy.backend.repository;

import com.carlofy.backend.model.ServicePackage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ServicePackageRepository extends JpaRepository<ServicePackage, Long> {
    @Query("SELECT DISTINCT p FROM ServicePackage p LEFT JOIN FETCH p.inclusions WHERE p.category.id = :categoryId AND p.active = true ORDER BY p.isRecommended DESC, p.id ASC")
    List<ServicePackage> findActiveByCategoryId(@Param("categoryId") Long categoryId);

    @Query("SELECT DISTINCT p FROM ServicePackage p LEFT JOIN FETCH p.inclusions WHERE p.category.id = :categoryId ORDER BY p.id ASC")
    List<ServicePackage> findAllByCategoryId(@Param("categoryId") Long categoryId);

    @Query("SELECT DISTINCT p FROM ServicePackage p LEFT JOIN FETCH p.inclusions LEFT JOIN FETCH p.category WHERE p.active = true ORDER BY p.category.displayOrder ASC, p.isRecommended DESC, p.id ASC")
    List<ServicePackage> findAllActiveWithCategory();

    @Query("SELECT p FROM ServicePackage p WHERE p.category.id = :categoryId AND LOWER(p.name) = LOWER(:name)")
    Optional<ServicePackage> findByCategoryIdAndNameIgnoreCase(@Param("categoryId") Long categoryId, @Param("name") String name);
}
