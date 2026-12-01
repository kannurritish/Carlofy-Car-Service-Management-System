package com.carlofy.backend.repository;

import com.carlofy.backend.model.HandoverLeg;
import com.carlofy.backend.model.MechanicLocation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Optional;

public interface MechanicLocationRepository extends JpaRepository<MechanicLocation, Long> {
    Optional<MechanicLocation> findTopByServiceRequestIdAndLegOrderByRecordedAtDescIdDesc(Long requestId, HandoverLeg leg);

    Optional<MechanicLocation> findTopByMechanicIdOrderByRecordedAtDescIdDesc(Long mechanicId);

    @Modifying
    @Transactional
    @Query("DELETE FROM MechanicLocation ml WHERE ml.recordedAt < :cutoff")
    int deleteOlderThan(@Param("cutoff") LocalDateTime cutoff);
}
