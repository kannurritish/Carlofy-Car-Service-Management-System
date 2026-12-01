package com.carlofy.backend.repository;

import com.carlofy.backend.model.SupportCategory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SupportCategoryRepository extends JpaRepository<SupportCategory, Long> {
    List<SupportCategory> findByActiveTrueOrderByDisplayOrderAscIdAsc();
    List<SupportCategory> findAllByOrderByDisplayOrderAscIdAsc();
    Optional<SupportCategory> findByNameIgnoreCase(String name);
}
