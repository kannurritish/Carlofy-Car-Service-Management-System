package com.carlofy.backend.repository;

import com.carlofy.backend.model.SosRequest;
import com.carlofy.backend.model.SosStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface SosRequestRepository extends JpaRepository<SosRequest, Long> {
    List<SosRequest> findByCustomerIdOrderByCreatedAtDesc(Long customerId);

    Optional<SosRequest> findTopByCustomerIdAndStatusNotInOrderByCreatedAtDesc(
            Long customerId, Collection<SosStatus> terminalStatuses);

    boolean existsByCustomerIdAndStatusNotIn(Long customerId, Collection<SosStatus> terminalStatuses);

    List<SosRequest> findAllByOrderByCreatedAtAsc();

    List<SosRequest> findByAssignedMechanicIdOrderByCreatedAtAsc(Long mechanicId);

    @Query("SELECT r FROM SosRequest r WHERE r.status = com.carlofy.backend.model.SosStatus.ASSIGNED AND r.assignedAt IS NOT NULL AND r.assignedAt < :cutoff")
    List<SosRequest> findExpiredAssignedRequests(@Param("cutoff") LocalDateTime cutoff);
}
