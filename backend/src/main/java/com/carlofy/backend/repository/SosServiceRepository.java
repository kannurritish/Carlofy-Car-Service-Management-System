package com.carlofy.backend.repository;

import com.carlofy.backend.model.SosServiceEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SosServiceRepository extends JpaRepository<SosServiceEntity, Long> {
    List<SosServiceEntity> findByActiveTrueOrderByIdAsc();
    List<SosServiceEntity> findAllByOrderByIdAsc();
    Optional<SosServiceEntity> findByNameIgnoreCase(String name);
}
