package com.carlofy.backend.repository;

import com.carlofy.backend.model.OtpAuditLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface OtpAuditLogRepository extends JpaRepository<OtpAuditLog, Long> {
    List<OtpAuditLog> findByRequestIdOrderByCreatedAtDescIdDesc(Long requestId);
}
