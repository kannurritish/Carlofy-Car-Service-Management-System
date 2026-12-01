package com.carlofy.backend.repository;

import com.carlofy.backend.model.CarModel;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CarModelRepository extends JpaRepository<CarModel, Long> {
    List<CarModel> findByBrandIdOrderByIdAsc(Long brandId);
    Optional<CarModel> findByBrandIdAndNameIgnoreCase(Long brandId, String name);
}
