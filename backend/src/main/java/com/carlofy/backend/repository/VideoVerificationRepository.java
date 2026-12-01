package com.carlofy.backend.repository;

import com.carlofy.backend.model.VideoVerification;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface VideoVerificationRepository extends JpaRepository<VideoVerification, Long> {
    List<VideoVerification> findByHandoverVideoId(Long videoId);

    List<VideoVerification> findByHandoverVideoIdIn(List<Long> videoIds);

    Optional<VideoVerification> findByHandoverVideoIdAndVerifierRole(Long videoId, VideoVerification.VerifierRole role);
}
