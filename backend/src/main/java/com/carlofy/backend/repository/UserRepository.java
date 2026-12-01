package com.carlofy.backend.repository;

import com.carlofy.backend.model.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email);
    Optional<User> findByEmailIgnoreCase(String email);
    boolean existsByEmail(String email);
    boolean existsByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCaseAndIdNot(String email, Long id);
    boolean existsByPhone(String phone);
    boolean existsByPhoneAndIdNot(String phone, Long id);

    List<User> findByRole(User.Role role);
    List<User> findByRoleAndApprovalStatus(User.Role role, User.ApprovalStatus approvalStatus);

    long countByStatusNot(User.UserStatus status);
    long countByRoleAndStatusNot(User.Role role, User.UserStatus status);
    long countByStatus(User.UserStatus status);
    long countByRoleAndStatus(User.Role role, User.UserStatus status);

    @Query("SELECT u FROM User u WHERE " +
           "((CAST(:status AS string) IS NULL AND u.status <> com.carlofy.backend.model.User$UserStatus.DELETED) OR u.status = :status) " +
           "AND (CAST(:role AS string) IS NULL OR u.role = :role) " +
           "AND (CAST(:search AS string) IS NULL OR LOWER(COALESCE(u.name, '')) LIKE LOWER(CONCAT('%', CAST(:search AS string), '%')) " +
           "     OR LOWER(COALESCE(u.email, '')) LIKE LOWER(CONCAT('%', CAST(:search AS string), '%')) " +
           "     OR LOWER(COALESCE(u.phone, '')) LIKE LOWER(CONCAT('%', CAST(:search AS string), '%')))")
    Page<User> searchAdminUsers(
            @Param("search") String search,
            @Param("role") User.Role role,
            @Param("status") User.UserStatus status,
            Pageable pageable
    );

    @Query("SELECT u FROM User u WHERE " +
           "((CAST(:status AS string) IS NULL AND u.status <> com.carlofy.backend.model.User$UserStatus.DELETED) OR u.status = :status) " +
           "AND (CAST(:role AS string) IS NULL OR u.role = :role) " +
           "AND (CAST(:search AS string) IS NULL OR LOWER(COALESCE(u.name, '')) LIKE LOWER(CONCAT('%', CAST(:search AS string), '%')) " +
           "     OR LOWER(COALESCE(u.email, '')) LIKE LOWER(CONCAT('%', CAST(:search AS string), '%')) " +
           "     OR LOWER(COALESCE(u.phone, '')) LIKE LOWER(CONCAT('%', CAST(:search AS string), '%')))")
    List<User> searchAdminUsersList(
            @Param("search") String search,
            @Param("role") User.Role role,
            @Param("status") User.UserStatus status,
            Sort sort
    );
}
