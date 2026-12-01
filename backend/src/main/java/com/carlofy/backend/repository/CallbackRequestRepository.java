package com.carlofy.backend.repository;

import com.carlofy.backend.model.CallbackRequest;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CallbackRequestRepository extends JpaRepository<CallbackRequest, Long> {
    List<CallbackRequest> findAllByOrderByStatusAscCreatedAtDesc();
    List<CallbackRequest> findByCustomerIdOrderByCreatedAtDesc(Long customerId);
}
