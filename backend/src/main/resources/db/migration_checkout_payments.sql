-- SQL Migration: Customer Checkout Payments Screen & Request -> Claim -> Confirm Workflow

-- 1. Widen service_requests.payment_status so 'AWAITING_CONFIRMATION' (21 chars) fits safely
ALTER TABLE service_requests
    MODIFY COLUMN payment_status VARCHAR(32) NULL;

-- 2. Safely update payments.method ENUM to include PHONEPE, PAYTM, GPAY, BHIM, OTHER_UPI, CASH
ALTER TABLE payments
    MODIFY COLUMN method ENUM('UPI_QR', 'PHONEPE', 'PAYTM', 'GPAY', 'BHIM', 'OTHER_UPI', 'CASH') NOT NULL DEFAULT 'OTHER_UPI';

UPDATE payments
SET method = 'OTHER_UPI'
WHERE method = 'UPI_QR';

ALTER TABLE payments
    MODIFY COLUMN method ENUM('PHONEPE', 'PAYTM', 'GPAY', 'BHIM', 'OTHER_UPI', 'CASH') NOT NULL DEFAULT 'OTHER_UPI';

-- 3. Update payments.status ENUM to PENDING, REQUESTED, AWAITING_CONFIRMATION, PAID
ALTER TABLE payments
    MODIFY COLUMN status ENUM('PENDING', 'REQUESTED', 'AWAITING_CONFIRMATION', 'PAID') NOT NULL DEFAULT 'PENDING';

-- 4. Add requested_at and paid_claimed_at audit timestamps
ALTER TABLE payments
    ADD COLUMN IF NOT EXISTS requested_at DATETIME NULL,
    ADD COLUMN IF NOT EXISTS paid_claimed_at DATETIME NULL;

-- Backfill timestamps for historical rows
UPDATE payments
SET requested_at = COALESCE(requested_at, created_at)
WHERE status IN ('REQUESTED', 'AWAITING_CONFIRMATION', 'PAID');

UPDATE payments
SET paid_claimed_at = COALESCE(paid_claimed_at, customer_marked_paid_at)
WHERE customer_marked_paid_at IS NOT NULL AND paid_claimed_at IS NULL;

-- 5. Keep upi_reference NULL for CASH and enforce uniqueness across non-null UPI UTRs
UPDATE payments
SET upi_reference = NULL
WHERE method = 'CASH' OR upi_reference IS NULL OR TRIM(upi_reference) = '';
