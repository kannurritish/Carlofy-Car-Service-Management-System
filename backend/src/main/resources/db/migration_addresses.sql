-- SQL Migration: Saved Addresses & Pickup/Delivery Snapshots on Service Requests

CREATE TABLE IF NOT EXISTS addresses (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    label VARCHAR(60) NOT NULL,
    contact_name VARCHAR(120) NOT NULL,
    contact_phone VARCHAR(30) NOT NULL,
    house VARCHAR(120) NOT NULL,
    street VARCHAR(200) NOT NULL,
    area VARCHAR(160) NOT NULL,
    landmark VARCHAR(200) NULL,
    city VARCHAR(100) NOT NULL,
    state VARCHAR(100) NOT NULL,
    pincode VARCHAR(10) NOT NULL,
    latitude DOUBLE NULL,
    longitude DOUBLE NULL,
    instructions TEXT NULL,
    is_default TINYINT(1) NOT NULL DEFAULT 0,
    archived TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT fk_addresses_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    INDEX idx_addresses_user_default (user_id, is_default)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE service_requests
    ADD COLUMN IF NOT EXISTS pickup_required TINYINT(1) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS pickup_address_id BIGINT NULL,
    ADD COLUMN IF NOT EXISTS delivery_address_id BIGINT NULL,
    ADD COLUMN IF NOT EXISTS pickup_address_snapshot TEXT NULL,
    ADD COLUMN IF NOT EXISTS pickup_contact_name VARCHAR(120) NULL,
    ADD COLUMN IF NOT EXISTS pickup_contact_phone VARCHAR(30) NULL,
    ADD COLUMN IF NOT EXISTS pickup_instructions TEXT NULL,
    ADD COLUMN IF NOT EXISTS pickup_latitude DOUBLE NULL,
    ADD COLUMN IF NOT EXISTS pickup_longitude DOUBLE NULL,
    ADD COLUMN IF NOT EXISTS delivery_address_snapshot TEXT NULL,
    ADD COLUMN IF NOT EXISTS delivery_contact_name VARCHAR(120) NULL,
    ADD COLUMN IF NOT EXISTS delivery_contact_phone VARCHAR(30) NULL,
    ADD COLUMN IF NOT EXISTS delivery_instructions TEXT NULL,
    ADD COLUMN IF NOT EXISTS delivery_latitude DOUBLE NULL,
    ADD COLUMN IF NOT EXISTS delivery_longitude DOUBLE NULL;

ALTER TABLE service_requests
    ADD CONSTRAINT fk_sr_pickup_address FOREIGN KEY (pickup_address_id) REFERENCES addresses (id) ON DELETE SET NULL,
    ADD CONSTRAINT fk_sr_delivery_address FOREIGN KEY (delivery_address_id) REFERENCES addresses (id) ON DELETE SET NULL;

ALTER TABLE logistics_requests
    MODIFY COLUMN pickup_address TEXT NULL;

ALTER TABLE service_requests
    MODIFY COLUMN pickup_address TEXT NULL;

-- Backfill existing pickup service requests so legacy data stays valid
UPDATE service_requests
SET pickup_required = 1,
    pickup_address_snapshot = COALESCE(pickup_address_snapshot, pickup_address),
    delivery_address_snapshot = COALESCE(delivery_address_snapshot, pickup_address)
WHERE dropoff_type = 'PICKUP_DELIVERY';
