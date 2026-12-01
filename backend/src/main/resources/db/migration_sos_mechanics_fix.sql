-- Fix: Ensure all existing mechanics have availability = 1 (true) where it's NULL
-- This addresses the root cause: Boolean.TRUE.equals(null) returns false,
-- causing the SOS Assign modal to show "No approved, available mechanics found"

UPDATE users
SET availability = 1,
    is_available = 1
WHERE role = 'MECHANIC'
  AND (availability IS NULL OR is_available IS NULL);

-- Also set default for any future rows
ALTER TABLE users
    ALTER COLUMN availability SET DEFAULT 1;
