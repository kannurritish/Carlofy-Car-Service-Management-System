-- Carlofy SOS / Emergency Service SQL Migration & Seed Script
-- Run against MySQL database: carlofy_db

-- 1. Optional mechanic live tracking & availability columns on users
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS last_latitude DOUBLE NULL,
    ADD COLUMN IF NOT EXISTS last_longitude DOUBLE NULL,
    ADD COLUMN IF NOT EXISTS last_seen_at DATETIME NULL,
    ADD COLUMN IF NOT EXISTS is_available TINYINT(1) NOT NULL DEFAULT 1;

UPDATE users SET is_available = COALESCE(availability, 1);

-- 2. Master SOS / Emergency Services catalog
CREATE TABLE IF NOT EXISTS sos_services (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL UNIQUE,
    icon_url VARCHAR(255) NOT NULL DEFAULT 'sos',
    description TEXT NULL,
    base_price DOUBLE NOT NULL DEFAULT 499,
    duration_text VARCHAR(100) NULL,
    inclusions TEXT NULL,
    available_from VARCHAR(16) NOT NULL DEFAULT '00:00',
    available_to VARCHAR(16) NOT NULL DEFAULT '23:59',
    active TINYINT(1) NOT NULL DEFAULT 1
);

-- 3. Customer SOS Requests
CREATE TABLE IF NOT EXISTS sos_requests (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    customer_id BIGINT NOT NULL,
    vehicle_id BIGINT NOT NULL,
    sos_service_id BIGINT NOT NULL,
    latitude DOUBLE NULL,
    longitude DOUBLE NULL,
    address_text TEXT NOT NULL,
    contact_phone VARCHAR(30) NOT NULL,
    callback_preference VARCHAR(40) NOT NULL DEFAULT '15 mins',
    notes TEXT NULL,
    extra_work_description TEXT NULL,
    extra_work_cost DOUBLE NULL DEFAULT 0,
    extra_work_approved TINYINT(1) NULL,
    needs_towing TINYINT(1) NOT NULL DEFAULT 0,
    needs_garage TINYINT(1) NOT NULL DEFAULT 0,
    status ENUM(
        'SOS_REQUESTED',
        'ASSIGNED',
        'ACCEPTED',
        'ON_THE_WAY',
        'ARRIVED',
        'COMPLETED',
        'CLOSED',
        'CANCELLED'
    ) NOT NULL DEFAULT 'SOS_REQUESTED',
    payment_status VARCHAR(32) NULL,
    eta_minutes INT NULL,
    assigned_mechanic_id BIGINT NULL,
    assigned_at DATETIME NULL,
    accepted_at DATETIME NULL,
    arrived_at DATETIME NULL,
    completed_at DATETIME NULL,
    final_amount DOUBLE NULL,
    converted_request_id BIGINT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_sos_customer FOREIGN KEY (customer_id) REFERENCES users(id),
    CONSTRAINT fk_sos_vehicle FOREIGN KEY (vehicle_id) REFERENCES cars(id),
    CONSTRAINT fk_sos_service FOREIGN KEY (sos_service_id) REFERENCES sos_services(id),
    CONSTRAINT fk_sos_mechanic FOREIGN KEY (assigned_mechanic_id) REFERENCES users(id),
    CONSTRAINT fk_sos_converted FOREIGN KEY (converted_request_id) REFERENCES service_requests(id)
);

CREATE INDEX idx_sos_requests_status_created ON sos_requests (status, created_at);
CREATE INDEX idx_sos_requests_customer ON sos_requests (customer_id, created_at);
CREATE INDEX idx_sos_requests_mechanic ON sos_requests (assigned_mechanic_id, status);

-- 4. SOS Request Media (customer evidence + mechanic evidence photos/videos)
CREATE TABLE IF NOT EXISTS sos_request_media (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    sos_request_id BIGINT NOT NULL,
    file_url LONGTEXT NOT NULL,
    type VARCHAR(20) NOT NULL DEFAULT 'IMAGE',
    uploaded_by BIGINT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_sos_media_request FOREIGN KEY (sos_request_id) REFERENCES sos_requests(id) ON DELETE CASCADE,
    CONSTRAINT fk_sos_media_user FOREIGN KEY (uploaded_by) REFERENCES users(id)
);

-- 5. SOS Status History (audit trail of every transition/flag)
CREATE TABLE IF NOT EXISTS sos_status_history (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    sos_request_id BIGINT NOT NULL,
    status VARCHAR(40) NOT NULL,
    changed_by BIGINT NULL,
    changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    note VARCHAR(500) NULL,
    CONSTRAINT fk_sos_hist_request FOREIGN KEY (sos_request_id) REFERENCES sos_requests(id) ON DELETE CASCADE,
    CONSTRAINT fk_sos_hist_user FOREIGN KEY (changed_by) REFERENCES users(id)
);

CREATE INDEX idx_sos_hist_request_at ON sos_status_history (sos_request_id, changed_at);

-- 6. Extend payments table so SOS requests reuse the existing checkout/confirmation flow cleanly
ALTER TABLE payments
    MODIFY COLUMN request_id BIGINT NULL,
    ADD COLUMN IF NOT EXISTS sos_request_id BIGINT NULL,
    ADD CONSTRAINT fk_payments_sos_request FOREIGN KEY (sos_request_id) REFERENCES sos_requests(id);

-- 7. Seed the 8 default Emergency SOS Services (idempotent)
INSERT INTO sos_services (name, icon_url, description, base_price, duration_text, inclusions, available_from, available_to, active)
VALUES
    ('Tyre Puncture', 'tyre', 'On-spot spare wheel swap or tubeless puncture repair at your breakdown location.', 499, '20 - 35 mins',
     'COVERED: Inspection of tyre puncture, tubeless plug repair or spare wheel fitment, wheel lug torque check.|EXTRA: New valve stem, alloy repair, or replacement tyre cost if sidewall damaged.',
     '00:00', '23:59', 1),
    ('Fuel Assistance', 'fuel', 'Emergency fuel delivery directly to your stranded car so you can reach the nearest station.', 399, '25 - 45 mins',
     'COVERED: Technician dispatch & safe fuel canister delivery at your location.|EXTRA: Actual fuel pump cost (Petrol/Diesel) billed as per station receipt.',
     '00:00', '23:59', 1),
    ('Battery Jumpstart', 'battery', 'High-output portable jumpstart and charging system voltage health check.', 599, '20 - 30 mins',
     'COVERED: Safe terminal jumpstart, alternator & battery health voltage test, terminal cleaning.|EXTRA: New battery replacement if cells are completely dead.',
     '00:00', '23:59', 1),
    ('Car Fluid Leakage', 'fluid', 'Urgent coolant, brake fluid, or engine oil leak inspection and emergency containment.', 699, '30 - 50 mins',
     'COVERED: Roadside underbody inspection, hose clamp tightening, emergency top-up diagnosis.|EXTRA: Replacement hoses, radiator parts, coolant/oil refills, or towing if unsafe to drive.',
     '06:00', '23:00', 1),
    ('Engine Problem', 'engine', 'OBD scanner roadside engine diagnostics for warning lights, overheating, or rough idle.', 799, '30 - 60 mins',
     'COVERED: OBD-II fault code scan, belt/ignition check, sensor & overheating stabilization.|EXTRA: Spare sensors, belts, ignition coils, or workshop towing if major repair is needed.',
     '06:00', '23:00', 1),
    ('Towing', 'towing', 'Flatbed or wheel-lift emergency vehicle recovery to your nearest Carlofy partner workshop.', 1499, '35 - 60 mins',
     'COVERED: Recovery dispatch & loading assistance up to first 10 km.|EXTRA: Distance beyond 10 km, toll charges, or underground basement recovery equipment.',
     '00:00', '23:59', 1),
    ('Breakdown/Won''t Start', 'breakdown', 'Comprehensive no-crank / no-start roadside electrical, starter, and fuel-pump check.', 699, '30 - 45 mins',
     'COVERED: Battery, starter relay, fuse box, immobilizer & basic fuel-delivery triage.|EXTRA: Starter motor, fuel pump replacement, or towing if workshop lift is needed.',
     '00:00', '23:59', 1),
    ('Lockout', 'lockout', 'Damage-free emergency car door unlocking when keys are locked inside the cabin or trunk.', 799, '25 - 40 mins',
     'COVERED: Non-destructive slim-wedge & air-cushion door entry with ownership verification.|EXTRA: Key transponder reprogramming or broken lock cylinder replacement.',
     '00:00', '23:59', 1)
ON DUPLICATE KEY UPDATE
    icon_url = VALUES(icon_url),
    description = VALUES(description),
    duration_text = VALUES(duration_text),
    inclusions = VALUES(inclusions);
