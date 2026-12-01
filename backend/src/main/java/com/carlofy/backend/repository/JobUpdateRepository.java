package com.carlofy.backend.repository;

import com.carlofy.backend.model.JobUpdate;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface JobUpdateRepository extends JpaRepository<JobUpdate, Long> {
    @Query("SELECT j FROM JobUpdate j LEFT JOIN FETCH j.mechanic WHERE j.serviceRequest.id = :requestId ORDER BY j.createdAt ASC")
    List<JobUpdate> findByServiceRequestIdOrderByCreatedAtAsc(@Param("requestId") Long requestId);
}
