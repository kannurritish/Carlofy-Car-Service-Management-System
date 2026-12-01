-- SQL Migration: Admin Users Management, Status Lifecycle & Admin Audit Log

-- 1. Add user management columns to users table
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS status ENUM('ACTIVE', 'BLOCKED', 'PENDING', 'DELETED') NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN IF NOT EXISTS blocked_reason VARCHAR(500) NULL,
    ADD COLUMN IF NOT EXISTS last_login_at DATETIME NULL,
    ADD COLUMN IF NOT EXISTS deleted_at DATETIME NULL,
    ADD COLUMN IF NOT EXISTS must_change_password TINYINT(1) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS created_by BIGINT NULL,
    ADD COLUMN IF NOT EXISTS created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Backfill existing users to ACTIVE
UPDATE users
SET status = 'ACTIVE'
WHERE status IS NULL;

-- Normalize blank phone numbers to NULL so unique index allows multiple unset phones
UPDATE users
SET phone = NULL
WHERE phone IS NOT NULL AND TRIM(phone) = '';

-- 2. Create admin_audit_log table
CREATE TABLE IF NOT EXISTS admin_audit_log (
    id BIGINT NOT NULL AUTO_INCREMENT,
    admin_id BIGINT NOT NULL,
    target_user_id BIGINT NOT NULL,
    action ENUM('CREATE', 'EDIT', 'BLOCK', 'UNBLOCK', 'RESET_PASSWORD', 'DELETE', 'ROLE_CHANGE') NOT NULL,
    details TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT fk_audit_admin FOREIGN KEY (admin_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_audit_target FOREIGN KEY (target_user_id) REFERENCES users (id) ON DELETE CASCADE,
    INDEX idx_audit_target_created (target_user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
