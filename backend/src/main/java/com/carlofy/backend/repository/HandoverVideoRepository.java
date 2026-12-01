package com.carlofy.backend.repository;

import com.carlofy.backend.model.HandoverLeg;
import com.carlofy.backend.model.HandoverVideo;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface HandoverVideoRepository extends JpaRepository<HandoverVideo, Long> {
    List<HandoverVideo> findByServiceRequestIdOrderByLegAscAttemptNoDesc(Long requestId);

    List<HandoverVideo> findByServiceRequestIdAndLegOrderByAttemptNoDesc(Long requestId, HandoverLeg leg);

    Optional<HandoverVideo> findTopByServiceRequestIdAndLegOrderByAttemptNoDesc(Long requestId, HandoverLeg leg);

    long countByServiceRequestIdAndLegAndStatus(Long requestId, HandoverLeg leg, HandoverVideo.VideoStatus status);

    @Query("SELECT hv FROM HandoverVideo hv JOIN FETCH hv.serviceRequest sr JOIN FETCH sr.user JOIN FETCH sr.car JOIN FETCH hv.mechanic " +
           "WHERE hv.status IN :statuses ORDER BY hv.createdAt ASC")
    List<HandoverVideo> findByStatusInWithDetails(@Param("statuses") List<HandoverVideo.VideoStatus> statuses);

    @Query("SELECT hv FROM HandoverVideo hv WHERE hv.serviceRequest.status = 'CLOSED' AND hv.createdAt < :cutoff")
    List<HandoverVideo> findExpiredForClosedRequests(@Param("cutoff") LocalDateTime cutoff);
}
