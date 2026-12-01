-- Carlofy Service Catalog & Guided Request Migration (MySQL 8.0+)
-- Creates service_categories, service_packages, package_inclusions, package_pricing, service_request_items
-- and extends service_requests with customer_notes, dropoff_type, and pickup_address.

USE carlofy_db;

CREATE TABLE IF NOT EXISTS service_categories (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL UNIQUE,
    icon_url VARCHAR(500) NOT NULL,
    tag VARCHAR(80) NULL,
    display_order INT NOT NULL DEFAULT 0,
    active TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS service_packages (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    category_id BIGINT NOT NULL,
    name VARCHAR(160) NOT NULL,
    description TEXT NULL,
    filter_tag VARCHAR(80) NULL,
    image_url VARCHAR(500) NOT NULL,
    interval_km INT NULL,
    interval_months INT NULL,
    duration_hours DOUBLE NULL,
    warranty_text VARCHAR(160) NULL,
    services_count INT NULL,
    original_price DOUBLE NOT NULL,
    offer_price DOUBLE NOT NULL,
    is_recommended TINYINT(1) NOT NULL DEFAULT 0,
    active TINYINT(1) NOT NULL DEFAULT 1,
    CONSTRAINT fk_service_packages_category
        FOREIGN KEY (category_id) REFERENCES service_categories (id)
        ON DELETE CASCADE,
    UNIQUE KEY uk_service_packages_cat_name (category_id, name)
);

CREATE TABLE IF NOT EXISTS package_inclusions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    package_id BIGINT NOT NULL,
    item_name VARCHAR(255) NOT NULL,
    CONSTRAINT fk_package_inclusions_package
        FOREIGN KEY (package_id) REFERENCES service_packages (id)
        ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS package_pricing (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    package_id BIGINT NOT NULL,
    brand_id BIGINT NULL,
    model_id BIGINT NULL,
    fuel_type VARCHAR(32) NULL,
    price DOUBLE NOT NULL,
    CONSTRAINT fk_package_pricing_package
        FOREIGN KEY (package_id) REFERENCES service_packages (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_package_pricing_brand
        FOREIGN KEY (brand_id) REFERENCES car_brands (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_package_pricing_model
        FOREIGN KEY (model_id) REFERENCES car_models (id)
        ON DELETE CASCADE
);

ALTER TABLE service_requests
    ADD COLUMN customer_notes TEXT NULL,
    ADD COLUMN dropoff_type VARCHAR(32) NULL,
    ADD COLUMN pickup_address VARCHAR(500) NULL;

CREATE TABLE IF NOT EXISTS service_request_items (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    request_id BIGINT NOT NULL,
    package_id BIGINT NOT NULL,
    quantity INT NOT NULL DEFAULT 1,
    price_at_booking DOUBLE NOT NULL,
    CONSTRAINT fk_request_items_request
        FOREIGN KEY (request_id) REFERENCES service_requests (id)
        ON DELETE CASCADE,
    CONSTRAINT fk_request_items_package
        FOREIGN KEY (package_id) REFERENCES service_packages (id)
        ON DELETE RESTRICT
);
