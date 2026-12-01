package com.carlofy.backend.repository;

import com.carlofy.backend.model.AdminAuditLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface AdminAuditLogRepository extends JpaRepository<AdminAuditLog, Long> {
    @Query("SELECT a FROM AdminAuditLog a LEFT JOIN FETCH a.admin WHERE a.targetUser.id = :targetUserId ORDER BY a.createdAt DESC, a.id DESC")
    List<AdminAuditLog> findByTargetUserIdOrderByCreatedAtDesc(@Param("targetUserId") Long targetUserId);
}
