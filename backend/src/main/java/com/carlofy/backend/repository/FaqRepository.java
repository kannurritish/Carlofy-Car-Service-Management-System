package com.carlofy.backend.repository;

import com.carlofy.backend.model.Faq;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface FaqRepository extends JpaRepository<Faq, Long> {
    List<Faq> findAllByOrderByCategoryDisplayOrderAscDisplayOrderAscIdAsc();

    @Query("SELECT f FROM Faq f WHERE f.active = true AND f.category.active = true " +
           "AND (CAST(:categoryId AS long) IS NULL OR f.category.id = :categoryId) " +
           "AND (CAST(:q AS string) IS NULL OR LOWER(f.question) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%')) " +
           "     OR LOWER(f.answer) LIKE LOWER(CONCAT('%', CAST(:q AS string), '%'))) " +
           "ORDER BY f.category.displayOrder ASC, f.displayOrder ASC, f.id ASC")
    List<Faq> searchActiveFaqs(@Param("categoryId") Long categoryId, @Param("q") String q);
}
