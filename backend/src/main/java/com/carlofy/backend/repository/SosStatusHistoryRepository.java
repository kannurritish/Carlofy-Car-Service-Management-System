package com.carlofy.backend.repository;

import com.carlofy.backend.model.SosStatusHistory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SosStatusHistoryRepository extends JpaRepository<SosStatusHistory, Long> {
    List<SosStatusHistory> findBySosRequestIdOrderByChangedAtAsc(Long sosRequestId);
}
