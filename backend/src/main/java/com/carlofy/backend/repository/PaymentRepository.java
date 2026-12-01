package com.carlofy.backend.repository;

import com.carlofy.backend.model.Payment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface PaymentRepository extends JpaRepository<Payment, Long> {
    Optional<Payment> findTopByServiceRequestIdOrderByCreatedAtDescIdDesc(Long requestId);

    Optional<Payment> findTopBySosRequestIdOrderByCreatedAtDescIdDesc(Long sosRequestId);

    boolean existsByServiceRequestIdAndStatus(Long requestId, Payment.PaymentStatus status);

    boolean existsBySosRequestIdAndStatus(Long sosRequestId, Payment.PaymentStatus status);

    boolean existsByUpiReferenceIgnoreCaseAndServiceRequestIdNot(String upiReference, Long requestId);

    boolean existsByUpiReferenceIgnoreCaseAndIdNot(String upiReference, Long paymentId);

    boolean existsByUpiReferenceIgnoreCase(String upiReference);

    @Query("SELECT COALESCE(SUM(p.amount), 0) FROM Payment p WHERE p.status = 'PAID'")
    Double sumTotalCollected();

    @Query("SELECT p FROM Payment p " +
            "LEFT JOIN FETCH p.serviceRequest sr LEFT JOIN FETCH sr.user LEFT JOIN FETCH sr.car LEFT JOIN FETCH sr.mechanic "
            +
            "LEFT JOIN FETCH p.sosRequest sos LEFT JOIN FETCH sos.customer LEFT JOIN FETCH sos.vehicle LEFT JOIN FETCH sos.assignedMechanic LEFT JOIN FETCH sos.sosService "
            +
            "LEFT JOIN FETCH p.confirmedBy " +
            "WHERE (CAST(:status AS string) IS NULL OR p.status = :status) " +
            "AND (CAST(:method AS string) IS NULL OR p.method = :method) " +
            "AND (CAST(:startDt AS LocalDateTime) IS NULL OR p.createdAt >= :startDt) " +
            "AND (CAST(:endDt AS LocalDateTime) IS NULL OR p.createdAt < :endDt) " +
            "ORDER BY p.createdAt DESC, p.id DESC")
    List<Payment> findFilteredForAdmin(
            @Param("status") Payment.PaymentStatus status,
            @Param("method") Payment.PaymentMethod method,
            @Param("startDt") LocalDateTime startDt,
            @Param("endDt") LocalDateTime endDt);
}
