package com.carlofy.backend.repository;

import com.carlofy.backend.model.PaymentSettings;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface PaymentSettingsRepository extends JpaRepository<PaymentSettings, Long> {
    Optional<PaymentSettings> findTopByOrderByIdAsc();
}
