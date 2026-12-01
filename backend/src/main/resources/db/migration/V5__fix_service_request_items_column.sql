-- ==============================================================================
-- V5__fix_service_request_items_column.sql — Align service_request_items with ServiceRequestItem.java
-- ==============================================================================

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'service_request_items' AND column_name = 'service_request_id'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'service_request_items' AND column_name = 'request_id'
    ) THEN
        ALTER TABLE public.service_request_items RENAME COLUMN service_request_id TO request_id;
    END IF;
END $$;
