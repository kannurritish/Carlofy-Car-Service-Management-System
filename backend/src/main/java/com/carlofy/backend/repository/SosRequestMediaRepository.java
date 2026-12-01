package com.carlofy.backend.repository;

import com.carlofy.backend.model.SosRequestMedia;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SosRequestMediaRepository extends JpaRepository<SosRequestMedia, Long> {
    List<SosRequestMedia> findBySosRequestIdOrderByCreatedAtAsc(Long sosRequestId);
}
