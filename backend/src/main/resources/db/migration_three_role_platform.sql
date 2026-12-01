-- Carlofy Three-Role Platform Migration (MySQL 8.0+)
-- Roles: CUSTOMER, MECHANIC, ADMIN
-- Preserves all existing users, cars, service_requests, visual_faults, repair_proofs, and notifications.

USE carlofy_db;

-- 1. USERS TABLE CHANGES
-- Convert Hibernate-generated ENUM to VARCHAR(32) so CUSTOMER, MECHANIC, ADMIN are supported cleanly
ALTER TABLE users
    MODIFY COLUMN role VARCHAR(32) NOT NULL DEFAULT 'CUSTOMER';

ALTER TABLE users
    ADD COLUMN specialization VARCHAR(255) NULL,
    ADD COLUMN experience_years INT NULL,
    ADD COLUMN availability TINYINT(1) NOT NULL DEFAULT 1,
    ADD COLUMN approval_status VARCHAR(32) NOT NULL DEFAULT 'APPROVED';

-- Ensure all existing customers and admins remain active/approved
UPDATE users
SET approval_status = 'APPROVED',
    availability = 1
WHERE role IN ('CUSTOMER', 'ADMIN') OR approval_status IS NULL;

-- 2. SERVICE_REQUESTS TABLE CHANGES
ALTER TABLE service_requests
    ADD COLUMN mechanic_id BIGINT NULL,
    ADD COLUMN estimate_amount DOUBLE NULL,
    ADD COLUMN estimate_status VARCHAR(32) NOT NULL DEFAULT 'NONE',
    ADD COLUMN assigned_at DATETIME(6) NULL,
    ADD COLUMN fault_verified TINYINT(1) NOT NULL DEFAULT 0,
    ADD COLUMN fault_verification_notes TEXT NULL;

ALTER TABLE service_requests
    ADD CONSTRAINT fk_service_requests_mechanic
        FOREIGN KEY (mechanic_id) REFERENCES users (id)
        ON DELETE SET NULL;

-- Migrate legacy service request statuses safely before enforcing NOT NULL on status
UPDATE service_requests
SET status = 'REQUESTED'
WHERE status = 'PENDING' OR status IS NULL;

UPDATE service_requests
SET status = 'CLOSED'
WHERE status = 'CANCELLED';

UPDATE service_requests
SET estimate_status = 'NONE'
WHERE estimate_status IS NULL;

ALTER TABLE service_requests
    MODIFY COLUMN status VARCHAR(40) NOT NULL DEFAULT 'REQUESTED';

-- 3. NEW TABLE: job_updates
CREATE TABLE IF NOT EXISTS job_updates (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    request_id BIGINT NOT NULL,
    mechanic_id BIGINT NOT NULL,
    note TEXT NOT NULL,
    media_url LONGTEXT NULL,
    status_at_update VARCHAR(40) NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT fk_job_updates_request
        FOREIGN KEY (request_id) REFERENCES service_requests (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_job_updates_mechanic
        FOREIGN KEY (mechanic_id) REFERENCES users (id)
        ON DELETE CASCADE,
    INDEX idx_job_updates_request_created (request_id, created_at)
);

-- 4. NEW TABLE: reviews
CREATE TABLE IF NOT EXISTS reviews (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    request_id BIGINT NOT NULL UNIQUE,
    customer_id BIGINT NOT NULL,
    mechanic_id BIGINT NULL,
    rating INT NOT NULL,
    comment TEXT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT chk_reviews_rating CHECK (rating BETWEEN 1 AND 5),
    CONSTRAINT fk_reviews_request
        FOREIGN KEY (request_id) REFERENCES service_requests (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_reviews_customer
        FOREIGN KEY (customer_id) REFERENCES users (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_reviews_mechanic
        FOREIGN KEY (mechanic_id) REFERENCES users (id)
        ON DELETE SET NULL,
    INDEX idx_reviews_mechanic (mechanic_id)
);
