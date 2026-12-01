-- ==============================================================================
-- V3__enable_rls.sql — Enable Row Level Security (RLS) on all public tables
-- No public/anon policies are created, blocking Supabase REST API anon access
-- while the Spring Boot backend's privileged database role continues to work.
-- ==============================================================================

DO $$
DECLARE
    tbl RECORD;
BEGIN
    FOR tbl IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'public'
          AND tablename <> 'flyway_schema_history'
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl.tablename);
    END LOOP;
END $$;
