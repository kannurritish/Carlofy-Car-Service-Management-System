package com.carlofy.backend.repository;

import com.carlofy.backend.model.ServiceRequestItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ServiceRequestItemRepository extends JpaRepository<ServiceRequestItem, Long> {
    List<ServiceRequestItem> findByServiceRequestId(Long requestId);
}
