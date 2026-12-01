-- Migration: Ensure unique constraint on upi_reference works cleanly with legacy rows and NULL for CASH
-- 1. Normalize any blank/whitespace upi_reference on existing rows to NULL so they don't collide
UPDATE payments
SET upi_reference = NULL
WHERE upi_reference IS NOT NULL AND TRIM(upi_reference) = '';

-- 2. Ensure unique index exists on upi_reference (MySQL allows multiple NULL values in a UNIQUE index)
SET @idx_exists = (
    SELECT COUNT(*)
    FROM information_schema.statistics
    WHERE table_schema = DATABASE()
      AND table_name = 'payments'
      AND index_name = 'uk_payments_upi_reference'
);

SET @sql = IF(
    @idx_exists = 0,
    'ALTER TABLE payments ADD CONSTRAINT uk_payments_upi_reference UNIQUE (upi_reference)',
    'SELECT 1'
);

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
