-- SQL Migration: Customer Reschedule & Rebook Support

-- 1. Add reschedule_count & rebooked_from_request_id to service_requests
ALTER TABLE service_requests
    ADD COLUMN IF NOT EXISTS reschedule_count INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS rebooked_from_request_id BIGINT NULL;

UPDATE service_requests
SET reschedule_count = 0
WHERE reschedule_count IS NULL;

-- Self-referencing FK for rebooked requests (nullable)
ALTER TABLE service_requests
    ADD CONSTRAINT fk_sr_rebooked_from FOREIGN KEY (rebooked_from_request_id) REFERENCES service_requests (id) ON DELETE SET NULL;

-- 2. Create reschedule_history table
CREATE TABLE IF NOT EXISTS reschedule_history (
    id BIGINT NOT NULL AUTO_INCREMENT,
    request_id BIGINT NOT NULL,
    old_date DATE NULL,
    old_slot_id BIGINT NULL,
    new_date DATE NOT NULL,
    new_slot_id BIGINT NOT NULL,
    old_pickup_address_id BIGINT NULL,
    new_pickup_address_id BIGINT NULL,
    old_delivery_address_id BIGINT NULL,
    new_delivery_address_id BIGINT NULL,
    reason VARCHAR(500) NULL,
    rescheduled_by BIGINT NOT NULL,
    rescheduled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT fk_rh_request FOREIGN KEY (request_id) REFERENCES service_requests (id) ON DELETE CASCADE,
    CONSTRAINT fk_rh_old_slot FOREIGN KEY (old_slot_id) REFERENCES service_slots (id) ON DELETE SET NULL,
    CONSTRAINT fk_rh_new_slot FOREIGN KEY (new_slot_id) REFERENCES service_slots (id) ON DELETE RESTRICT,
    CONSTRAINT fk_rh_user FOREIGN KEY (rescheduled_by) REFERENCES users (id) ON DELETE RESTRICT,
    INDEX idx_rh_request_at (request_id, rescheduled_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
