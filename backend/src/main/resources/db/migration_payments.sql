-- SQL Migration: Lightweight UPI QR & Cash Payment Step

CREATE TABLE IF NOT EXISTS payment_settings (
    id BIGINT NOT NULL AUTO_INCREMENT,
    garage_upi_id VARCHAR(120) NOT NULL,
    garage_name VARCHAR(120) NOT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO payment_settings (id, garage_upi_id, garage_name, updated_at)
SELECT 1, 'carlofy@upi', 'Carlofy Garage', NOW()
WHERE NOT EXISTS (SELECT 1 FROM payment_settings WHERE id = 1);

CREATE TABLE IF NOT EXISTS payments (
    id BIGINT NOT NULL AUTO_INCREMENT,
    request_id BIGINT NOT NULL,
    amount DOUBLE NOT NULL,
    method ENUM('UPI_QR', 'CASH') NOT NULL DEFAULT 'UPI_QR',
    status ENUM('PENDING', 'PAID') NOT NULL DEFAULT 'PENDING',
    upi_reference VARCHAR(120) NULL,
    customer_marked_paid TINYINT(1) NOT NULL DEFAULT 0,
    customer_marked_paid_at DATETIME NULL,
    confirmed_by BIGINT NULL,
    confirmed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT fk_payments_request FOREIGN KEY (request_id) REFERENCES service_requests (id) ON DELETE CASCADE,
    CONSTRAINT fk_payments_confirmed_by FOREIGN KEY (confirmed_by) REFERENCES users (id) ON DELETE SET NULL,
    INDEX idx_payments_status_created (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE service_requests
    ADD COLUMN IF NOT EXISTS final_amount DOUBLE NULL,
    ADD COLUMN IF NOT EXISTS payment_status VARCHAR(20) NULL;

-- Backfill existing historical requests so legacy data continues to work seamlessly
UPDATE service_requests
SET final_amount = COALESCE(final_amount, estimate_amount, cost, 0),
    payment_status = CASE
        WHEN status = 'CLOSED' THEN 'PAID'
        WHEN status IN ('COMPLETED', 'OUT_FOR_DELIVERY', 'DELIVERED') THEN 'PENDING'
        ELSE payment_status
    END
WHERE status IN ('COMPLETED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CLOSED');
