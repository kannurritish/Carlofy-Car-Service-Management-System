package com.carlofy.backend.dto;

import com.carlofy.backend.model.User;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@AllArgsConstructor
@NoArgsConstructor
public class AuthResponse {
    private String accessToken;
    private String tokenType = "Bearer";
    private UserDto user;

    public AuthResponse(String accessToken, UserDto user) {
        this.accessToken = accessToken;
        this.user = user;
    }

    @Data
    @AllArgsConstructor
    @NoArgsConstructor
    public static class UserDto {
        private Long id;
        private String email;
        private String name;
        private String phone;
        private String role;
        private String profileImage;
        private String specialization;
        private Integer experienceYears;
        private Boolean availability;
        private String approvalStatus;
        private String status;
        private String blockedReason;
        private Boolean mustChangePassword;
        private LocalDateTime lastLoginAt;
        private LocalDateTime createdAt;

        public static UserDto fromUser(User user) {
            UserDto dto = new UserDto();
            dto.setId(user.getId());
            dto.setEmail(user.getEmail());
            dto.setName(user.getName());
            dto.setPhone(user.getPhone());
            dto.setRole(user.getRole() != null ? user.getRole().name() : null);
            dto.setProfileImage(user.getProfileImage());
            dto.setSpecialization(user.getSpecialization());
            dto.setExperienceYears(user.getExperienceYears());
            dto.setAvailability(user.getAvailability());
            dto.setApprovalStatus(user.getApprovalStatus() != null ? user.getApprovalStatus().name() : null);
            dto.setStatus(user.getStatus() != null ? user.getStatus().name() : "ACTIVE");
            dto.setBlockedReason(user.getBlockedReason());
            dto.setMustChangePassword(Boolean.TRUE.equals(user.getMustChangePassword()));
            dto.setLastLoginAt(user.getLastLoginAt());
            dto.setCreatedAt(user.getCreatedAt());
            return dto;
        }
    }
}
