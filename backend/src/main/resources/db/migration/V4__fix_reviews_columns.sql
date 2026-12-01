-- ==============================================================================
-- V4__fix_reviews_columns.sql — Align reviews table columns with Review.java
-- ==============================================================================

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'reviews' AND column_name = 'service_request_id'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'reviews' AND column_name = 'request_id'
    ) THEN
        ALTER TABLE public.reviews RENAME COLUMN service_request_id TO request_id;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'reviews' AND column_name = 'user_id'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'reviews' AND column_name = 'customer_id'
    ) THEN
        ALTER TABLE public.reviews RENAME COLUMN user_id TO customer_id;
    END IF;
END $$;
