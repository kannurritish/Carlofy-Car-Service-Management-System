package com.carlofy.backend.repository;

import com.carlofy.backend.model.HandoverLeg;
import com.carlofy.backend.model.TripLeg;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface TripLegRepository extends JpaRepository<TripLeg, Long> {
    Optional<TripLeg> findTopByServiceRequestIdAndLegOrderByStartedAtDescIdDesc(Long requestId, HandoverLeg leg);

    Optional<TripLeg> findTopByServiceRequestIdAndStatusOrderByStartedAtDescIdDesc(Long requestId, TripLeg.TripStatus status);

    @Query("SELECT tl FROM TripLeg tl JOIN FETCH tl.serviceRequest sr JOIN FETCH sr.user JOIN FETCH sr.car JOIN FETCH tl.mechanic " +
           "WHERE tl.status = :status ORDER BY tl.startedAt DESC")
    List<TripLeg> findByStatusWithDetails(@Param("status") TripLeg.TripStatus status);
}
