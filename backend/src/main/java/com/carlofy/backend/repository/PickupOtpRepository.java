package com.carlofy.backend.repository;

import com.carlofy.backend.model.PickupOtp;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PickupOtpRepository extends JpaRepository<PickupOtp, Long> {
    Optional<PickupOtp> findTopByServiceRequestIdAndTypeOrderByCreatedAtDescIdDesc(
            Long requestId, PickupOtp.OtpType type);

    Optional<PickupOtp> findTopByServiceRequestIdAndTypeAndInvalidatedFalseOrderByCreatedAtDescIdDesc(
            Long requestId, PickupOtp.OtpType type);

    Optional<PickupOtp> findTopByServiceRequestIdOrderByCreatedAtDescIdDesc(Long requestId);

    List<PickupOtp> findByServiceRequestIdAndTypeAndVerifiedFalseAndInvalidatedFalse(
            Long requestId, PickupOtp.OtpType type);

    List<PickupOtp> findByServiceRequestIdAndVerifiedFalseAndInvalidatedFalse(Long requestId);

    boolean existsByServiceRequestIdAndTypeAndVerifiedTrue(Long requestId, PickupOtp.OtpType type);
}
