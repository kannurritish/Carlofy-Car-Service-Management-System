-- Carlofy Guided Add-Vehicle Migration (MySQL 8.0+)
-- Creates car_brands and car_models and updates cars (vehicles) with brand/model/number_plate/colour links.
-- Preserves all existing vehicle and service_request records.

USE carlofy_db;

CREATE TABLE IF NOT EXISTS car_brands (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    logo_url VARCHAR(500) NOT NULL
);

CREATE TABLE IF NOT EXISTS car_models (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    brand_id BIGINT NOT NULL,
    name VARCHAR(120) NOT NULL,
    image_url VARCHAR(500) NOT NULL,
    CONSTRAINT fk_car_models_brand
        FOREIGN KEY (brand_id) REFERENCES car_brands (id)
        ON DELETE CASCADE,
    UNIQUE KEY uk_car_models_brand_name (brand_id, name)
);

-- Update existing cars table (used as the vehicles table across service_requests, visual_faults, vehicle twins)
ALTER TABLE cars
    ADD COLUMN brand_id BIGINT NULL,
    ADD COLUMN model_id BIGINT NULL,
    ADD COLUMN custom_model_name VARCHAR(120) NULL,
    ADD COLUMN number_plate VARCHAR(32) NULL,
    ADD COLUMN colour VARCHAR(64) NULL;

-- Backfill unique number_plate cleanly from existing number column without failing on legacy duplicates
UPDATE cars c
JOIN (
    SELECT MIN(id) AS min_id,
           UPPER(REPLACE(REPLACE(TRIM(number), '-', ''), ' ', '')) AS norm_plate
    FROM cars
    WHERE number IS NOT NULL AND TRIM(number) <> ''
    GROUP BY norm_plate
) t ON c.id = t.min_id
SET c.number_plate = t.norm_plate
WHERE c.number_plate IS NULL;

ALTER TABLE cars
    ADD CONSTRAINT uk_cars_number_plate UNIQUE (number_plate),
    ADD CONSTRAINT fk_cars_brand FOREIGN KEY (brand_id) REFERENCES car_brands (id) ON DELETE SET NULL,
    ADD CONSTRAINT fk_cars_model FOREIGN KEY (model_id) REFERENCES car_models (id) ON DELETE SET NULL;
