-- SQL Migration: Replace Per-Date Admin Slots with 5 Fixed Default Service Slots

-- 1. Archive legacy per-date service_slots table if it has the old `date` column
DROP TABLE IF EXISTS service_slots_legacy;
CREATE TABLE IF NOT EXISTS service_slots_legacy LIKE service_slots;
INSERT IGNORE INTO service_slots_legacy SELECT * FROM service_slots;

DROP TABLE IF EXISTS service_slots;

CREATE TABLE service_slots (
    id BIGINT NOT NULL AUTO_INCREMENT,
    label VARCHAR(60) NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    capacity INT NOT NULL DEFAULT 30,
    PRIMARY KEY (id),
    UNIQUE KEY uk_service_slots_label (label)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2. Seed the 5 fixed daily default slots
INSERT INTO service_slots (id, label, start_time, end_time, capacity) VALUES
    (1, '09:00 AM - 11:00 AM', '09:00:00', '11:00:00', 30),
    (2, '11:00 AM - 01:00 PM', '11:00:00', '13:00:00', 30),
    (3, '02:00 PM - 04:00 PM', '14:00:00', '16:00:00', 30),
    (4, '04:00 PM - 06:00 PM', '16:00:00', '18:00:00', 30),
    (5, '06:00 PM - 08:00 PM', '18:00:00', '20:00:00', 30);

-- 3. Add slot_id and slot_date to service_requests
ALTER TABLE service_requests
    ADD COLUMN IF NOT EXISTS slot_id BIGINT NULL,
    ADD COLUMN IF NOT EXISTS slot_date DATE NULL;

-- 4. Map existing requests from old booking_date/booking_time to closest matching default slot ID (default = 1)
UPDATE service_requests
SET slot_date = COALESCE(slot_date, booking_date, request_date),
    slot_id = COALESCE(slot_id, CASE
        WHEN booking_time LIKE '09:%' OR booking_time LIKE '10:%' OR booking_time LIKE '%09:00 AM%' THEN 1
        WHEN booking_time LIKE '11:%' OR booking_time LIKE '12:%' OR booking_time LIKE '%11:00 AM%' THEN 2
        WHEN booking_time LIKE '01:%' OR booking_time LIKE '02:%' OR booking_time LIKE '03:%' OR booking_time LIKE '%02:00 PM%' THEN 3
        WHEN booking_time LIKE '04:%' OR booking_time LIKE '05:%' OR booking_time LIKE '%04:00 PM%' THEN 4
        WHEN booking_time LIKE '06:%' OR booking_time LIKE '07:%' OR booking_time LIKE '08:%' OR booking_time LIKE '%06:00 PM%' THEN 5
        ELSE 1
    END);

UPDATE service_requests sr
JOIN service_slots ss ON ss.id = sr.slot_id
SET sr.booking_time = COALESCE(NULLIF(TRIM(sr.booking_time), ''), ss.label);

ALTER TABLE service_requests
    ADD CONSTRAINT fk_sr_slot FOREIGN KEY (slot_id) REFERENCES service_slots (id) ON DELETE SET NULL;

CREATE INDEX idx_sr_slot_date ON service_requests (slot_id, slot_date);

-- Old per-date data is archived in service_slots_legacy (drop below if no longer needed):
-- DROP TABLE IF EXISTS service_slots_legacy;
