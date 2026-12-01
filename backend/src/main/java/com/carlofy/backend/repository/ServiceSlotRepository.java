package com.carlofy.backend.repository;

import com.carlofy.backend.model.ServiceSlot;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ServiceSlotRepository extends JpaRepository<ServiceSlot, Long> {
    List<ServiceSlot> findAllByOrderByStartTimeAsc();

    Optional<ServiceSlot> findByLabelIgnoreCase(String label);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM ServiceSlot s WHERE s.id = :id")
    Optional<ServiceSlot> findByIdForUpdate(@Param("id") Long id);
}
