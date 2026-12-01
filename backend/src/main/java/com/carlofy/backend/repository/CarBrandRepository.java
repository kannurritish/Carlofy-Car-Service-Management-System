package com.carlofy.backend.repository;

import com.carlofy.backend.model.CarBrand;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CarBrandRepository extends JpaRepository<CarBrand, Long> {
    List<CarBrand> findAllByOrderByIdAsc();
    Optional<CarBrand> findByNameIgnoreCase(String name);
}
