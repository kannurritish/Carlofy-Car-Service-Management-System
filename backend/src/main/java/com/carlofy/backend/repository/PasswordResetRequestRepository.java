package com.carlofy.backend.repository;

import com.carlofy.backend.model.PasswordResetRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface PasswordResetRequestRepository extends JpaRepository<PasswordResetRequest, Long> {
    boolean existsByCustomerIdAndStatus(Long customerId, String status);

    long countByStatus(String status);

    @Query("SELECT r FROM PasswordResetRequest r LEFT JOIN FETCH r.customer LEFT JOIN FETCH r.handledBy " +
           "WHERE r.status = :status ORDER BY r.createdAt DESC, r.id DESC")
    List<PasswordResetRequest> findByStatusWithDetails(@Param("status") String status);

    @Query("SELECT r FROM PasswordResetRequest r LEFT JOIN FETCH r.customer LEFT JOIN FETCH r.handledBy " +
           "ORDER BY r.createdAt DESC, r.id DESC")
    List<PasswordResetRequest> findAllWithDetails();
}
