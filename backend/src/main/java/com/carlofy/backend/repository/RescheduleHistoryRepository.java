package com.carlofy.backend.repository;

import com.carlofy.backend.model.RescheduleHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface RescheduleHistoryRepository extends JpaRepository<RescheduleHistory, Long> {
    @Query("SELECT r FROM RescheduleHistory r LEFT JOIN FETCH r.oldSlot LEFT JOIN FETCH r.newSlot LEFT JOIN FETCH r.rescheduledBy WHERE r.serviceRequest.id = :requestId ORDER BY r.rescheduledAt DESC, r.id DESC")
    List<RescheduleHistory> findByServiceRequestIdOrderByRescheduledAtDesc(@Param("requestId") Long requestId);
}
