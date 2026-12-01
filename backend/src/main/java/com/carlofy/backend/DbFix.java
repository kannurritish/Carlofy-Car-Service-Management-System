package com.carlofy.backend;

/**
 * Legacy MySQL schema fix utility — superseded by Flyway migrations in
 * src/main/resources/db/migration/ (V1__init_schema.sql, V2__seed_data.sql, V3__enable_rls.sql).
 */
public class DbFix {
    public static void main(String[] args) {
        System.out.println("Schema migrations are now managed automatically by Flyway on PostgreSQL/Supabase.");
    }
}
