-- SQL Migration: Replace UPI QR with UPI App Options & Unique UTR Enforcement

-- 1. Widen notifications.message to TEXT so payment links (upi://pay?...) never truncate
ALTER TABLE notifications
    MODIFY COLUMN message TEXT NOT NULL;

-- 2. Safely migrate payments.method ENUM('UPI_QR', 'CASH') -> ENUM('PHONEPE', 'PAYTM', 'GPAY', 'OTHER_UPI', 'CASH')
-- Step 2a: Expand enum temporarily to retain old UPI_QR rows while adding new methods
ALTER TABLE payments
    MODIFY COLUMN method ENUM('UPI_QR', 'PHONEPE', 'PAYTM', 'GPAY', 'OTHER_UPI', 'CASH') NOT NULL DEFAULT 'OTHER_UPI';

-- Step 2b: Map all historical UPI_QR rows to OTHER_UPI without losing any payment records
UPDATE payments
SET method = 'OTHER_UPI'
WHERE method = 'UPI_QR';

-- Step 2c: Finalize method ENUM definition
ALTER TABLE payments
    MODIFY COLUMN method ENUM('PHONEPE', 'PAYTM', 'GPAY', 'OTHER_UPI', 'CASH') NOT NULL DEFAULT 'OTHER_UPI';

-- 3. Normalize upi_reference (NULL for CASH and blank values) and enforce uniqueness for non-null UTRs
UPDATE payments
SET upi_reference = NULL
WHERE method = 'CASH' OR upi_reference IS NULL OR TRIM(upi_reference) = '';

ALTER TABLE payments
    ADD CONSTRAINT uk_payments_upi_reference UNIQUE (upi_reference);
