-- SQL Migration: OTP-Secured Pickup & Delivery Verification + Audit Trail

CREATE TABLE IF NOT EXISTS pickup_otps (
    id BIGINT NOT NULL AUTO_INCREMENT,
    request_id BIGINT NOT NULL,
    type ENUM('PICKUP', 'DELIVERY') NOT NULL,
    otp_hash VARCHAR(255) NOT NULL,
    customer_otp_encrypted VARCHAR(512) NULL,
    expires_at DATETIME NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    max_attempts INT NOT NULL DEFAULT 5,
    verified TINYINT(1) NOT NULL DEFAULT 0,
    invalidated TINYINT(1) NOT NULL DEFAULT 0,
    verified_at DATETIME NULL,
    verified_by BIGINT NULL,
    last_sent_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT fk_pickup_otps_request FOREIGN KEY (request_id) REFERENCES service_requests (id) ON DELETE CASCADE,
    CONSTRAINT fk_pickup_otps_verifier FOREIGN KEY (verified_by) REFERENCES users (id) ON DELETE SET NULL,
    INDEX idx_pickup_otps_req_type (request_id, type, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS otp_audit_logs (
    id BIGINT NOT NULL AUTO_INCREMENT,
    request_id BIGINT NOT NULL,
    otp_id BIGINT NULL,
    otp_type VARCHAR(20) NOT NULL,
    event_type VARCHAR(30) NOT NULL,
    actor_id BIGINT NULL,
    actor_role VARCHAR(32) NULL,
    details VARCHAR(500) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    INDEX idx_otp_audit_request (request_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE service_requests
    ADD COLUMN IF NOT EXISTS mechanic_accepted_at DATETIME NULL,
    ADD COLUMN IF NOT EXISTS picked_up_at DATETIME NULL,
    ADD COLUMN IF NOT EXISTS delivered_at DATETIME NULL,
    ADD COLUMN IF NOT EXISTS decline_reason VARCHAR(500) NULL,
    ADD COLUMN IF NOT EXISTS customer_unavailable_reason VARCHAR(500) NULL;

-- Ensure notifications table exists (already managed by JPA)
CREATE TABLE IF NOT EXISTS notifications (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    message VARCHAR(255) NOT NULL,
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
