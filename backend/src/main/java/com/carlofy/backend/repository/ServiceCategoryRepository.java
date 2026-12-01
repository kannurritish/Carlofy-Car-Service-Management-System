package com.carlofy.backend.repository;

import com.carlofy.backend.model.ServiceCategory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ServiceCategoryRepository extends JpaRepository<ServiceCategory, Long> {
    List<ServiceCategory> findByActiveTrueOrderByDisplayOrderAscIdAsc();
    List<ServiceCategory> findAllByOrderByDisplayOrderAscIdAsc();
    Optional<ServiceCategory> findByNameIgnoreCase(String name);
}
