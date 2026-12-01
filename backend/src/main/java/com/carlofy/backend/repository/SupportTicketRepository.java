package com.carlofy.backend.repository;

import com.carlofy.backend.model.SupportTicket;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface SupportTicketRepository extends JpaRepository<SupportTicket, Long> {
    List<SupportTicket> findByCustomerIdOrderByUpdatedAtDesc(Long customerId);

    long countByCustomerIdAndCreatedAtAfter(Long customerId, LocalDateTime after);

    long countByStatusIn(List<SupportTicket.Status> statuses);

    List<SupportTicket> findByStatusAndResolvedAtBefore(SupportTicket.Status status, LocalDateTime cutoff);

    @Query("SELECT t FROM SupportTicket t WHERE " +
           "(CAST(:status AS string) IS NULL OR t.status = :status) " +
           "AND (CAST(:categoryId AS long) IS NULL OR t.category.id = :categoryId) " +
           "AND (CAST(:priority AS string) IS NULL OR t.priority = :priority) " +
           "AND (CAST(:fromDate AS LocalDateTime) IS NULL OR t.createdAt >= :fromDate) " +
           "AND (CAST(:toDate AS LocalDateTime) IS NULL OR t.createdAt <= :toDate) " +
           "AND (CAST(:search AS string) IS NULL OR LOWER(t.ticketNo) LIKE LOWER(CONCAT('%', CAST(:search AS string), '%')) " +
           "     OR LOWER(t.subject) LIKE LOWER(CONCAT('%', CAST(:search AS string), '%')) " +
           "     OR LOWER(t.customer.name) LIKE LOWER(CONCAT('%', CAST(:search AS string), '%')) " +
           "     OR LOWER(t.customer.email) LIKE LOWER(CONCAT('%', CAST(:search AS string), '%')))")
    Page<SupportTicket> searchAdminTickets(
            @Param("status") SupportTicket.Status status,
            @Param("categoryId") Long categoryId,
            @Param("priority") SupportTicket.Priority priority,
            @Param("fromDate") LocalDateTime fromDate,
            @Param("toDate") LocalDateTime toDate,
            @Param("search") String search,
            Pageable pageable
    );
}
