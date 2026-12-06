import { pool } from "./db";

const REQUIRED_COLUMNS: Record<string, string[]> = {
  tenants: [
    "id", "name", "plan", "status", "subscription_start_date", "subscription_end_date", "last_sync_at",
    "sync_frequency", "primary_color", "accent_color", "logo_url", "selected_theme_id", "trial_ends_at",
    "contact_email", "notes", "created_at", "updated_at", "claim_approved_at",
  ],
  users: [
    "id", "tenant_id", "email", "password_hash", "role", "first_name", "last_name", "profile_image_url",
    "is_active", "email_verified_at", "email_verification_token", "email_verification_expires_at", "created_at", "updated_at",
  ],
  researcher_profiles: [
    "id", "tenant_id", "openalex_id", "display_name", "title", "bio", "profile_image_url", "cv_url",
    "current_affiliation", "current_position", "current_affiliation_url", "current_affiliation_start_date", "email",
    "orcid_url", "google_scholar_url", "research_gate_url", "linkedin_url", "website_url", "twitter_url",
    "selected_theme_id", "is_public", "last_synced_at", "created_at", "updated_at", "linked_openalex_ids",
  ],
  domains: [
    "id", "tenant_id", "hostname", "is_primary", "is_subdomain", "ssl_status", "verified_at", "created_at",
  ],
  openalex_data: ["id", "openalex_id", "data_type", "data", "last_updated"],
  research_topics: ["id", "openalex_id", "topic_id", "display_name", "count", "subfield", "field", "domain", "value"],
  publications: [
    "id", "openalex_id", "work_id", "title", "author_names", "journal", "publication_year", "citation_count",
    "topics", "doi", "is_open_access", "publication_type", "is_review_article", "is_featured", "pdf_url",
  ],
  affiliations: [
    "id", "openalex_id", "institution_id", "institution_name", "institution_type", "country_code", "years", "start_year", "end_year",
  ],
  profile_sections: ["id", "profile_id", "title", "content", "section_type", "sort_order", "is_visible", "created_at", "updated_at"],
  manual_publications: [
    "id", "profile_id", "title", "author_names", "journal", "publication_year", "doi", "url", "publication_type", "created_at",
  ],
};

// Every column Drizzle selects must be listed above: a select() names all of
// the schema's columns, so one missing column fails every query on that
// table. That is how the PR #10 columns (added by ALTERs the app role was not
// allowed to run on owner-created tables) took every customer site down while
// this check still reported "ok".

// Tables whose upsert logic relies on Drizzle's onConflictDoUpdate — Postgres
// requires an actual unique constraint/index on these columns for that to work.
// A table created before the constraint existed (or under a different owner
// that blocked later ALTERs) can pass the column check above yet still fail
// every upsert with "no unique or exclusion constraint matching the ON
// CONFLICT specification" — this caught OpenAlex sync silently failing on
// every publication for exactly that reason.
const REQUIRED_UNIQUE_CONSTRAINTS: Record<string, string[]> = {
  publications: ["openalex_id", "work_id"],
  openalex_data: ["openalex_id", "data_type"],
};

// Tables the app reads/writes at runtime. Kept separate from REQUIRED_COLUMNS
// because some of these (payments, profile_analytics*, sync_logs) were
// created by the DB owner role via phpPgAdmin rather than by the app's own
// migrations — creating a table grants no privileges to other roles in
// Postgres, so these can exist with the right columns and still be
// completely unusable to the app. That combination (table present, columns
// present, privileges absent) is exactly what surfaced as 500s on customer
// delete/payments/analytics with no earlier warning from this health check.
const APP_TABLES = Array.from(new Set([
  ...Object.keys(REQUIRED_COLUMNS),
  "payments",
  "profile_analytics",
  "profile_analytics_daily",
  "sync_logs",
  "password_reset_tokens",
]));

export type DatabaseHealth = {
  connected: boolean;
  schemaReady: boolean;
  category: "ok" | "database_unreachable" | "schema_incomplete";
  missingColumns: string[];
  missingConstraints: string[];
  missingPrivileges: string[];
};

export async function checkDatabaseHealth(): Promise<DatabaseHealth> {
  if (!pool) {
    return {
      connected: false,
      schemaReady: false,
      category: "database_unreachable",
      missingColumns: [],
      missingConstraints: [],
      missingPrivileges: [],
    };
  }

  let client: any;
  try {
    client = await pool.connect();
    await client.query("SELECT 1");
    const tableNames = Object.keys(REQUIRED_COLUMNS);
    const result = await client.query(
      `SELECT table_name, column_name
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
      [tableNames],
    );
    const rows = result.rows as Array<{ table_name: string; column_name: string }>;
    const available = new Set(rows.map((row) => `${row.table_name}.${row.column_name}`));
    const missingColumns = Object.entries(REQUIRED_COLUMNS).flatMap(([table, columns]) =>
      columns
        .filter((column) => !available.has(`${table}.${column}`))
        .map((column) => `${table}.${column}`),
    );

    // Query pg_index directly rather than pg_constraint: Postgres accepts any
    // unique index as an ON CONFLICT arbiter, not just ones backed by a formal
    // ALTER TABLE ADD CONSTRAINT — a plain CREATE UNIQUE INDEX (which is how
    // some of these were actually created) works too but has no pg_constraint
    // row, so a constraint-only check reports false positives here.
    const constraintTables = Object.keys(REQUIRED_UNIQUE_CONSTRAINTS);
    const constraintResult = await client.query(
      `SELECT t.relname AS table_name, array_agg(a.attname::text ORDER BY a.attname) AS columns
       FROM pg_index i
       JOIN pg_class t ON t.oid = i.indrelid
       JOIN pg_namespace n ON n.oid = t.relnamespace
       JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(i.indkey)
       WHERE n.nspname = 'public' AND t.relname = ANY($1::text[]) AND i.indisunique = true
       GROUP BY t.relname, i.indexrelid`,
      [constraintTables],
    );
    const constraintRows = constraintResult.rows as Array<{ table_name: string; columns: string[] }>;
    const constraintSets = new Set(
      constraintRows.map((row) => `${row.table_name}:${[...row.columns].sort().join(",")}`),
    );
    const missingConstraints = Object.entries(REQUIRED_UNIQUE_CONSTRAINTS)
      .filter(([table, columns]) => !constraintSets.has(`${table}:${[...columns].sort().join(",")}`))
      .map(([table, columns]) => `${table}(${columns.join(", ")})`);

    // has_table_privilege reflects what the connected role can actually do —
    // unlike the column/constraint checks above, a table can pass both of
    // those and still be entirely unusable if it was created by a different
    // role that never granted this one access.
    const privilegeResult = await client.query(
      `SELECT
         tbl AS table_name,
         has_table_privilege(current_user, tbl, 'SELECT') AS can_select,
         has_table_privilege(current_user, tbl, 'INSERT') AS can_insert,
         has_table_privilege(current_user, tbl, 'UPDATE') AS can_update,
         has_table_privilege(current_user, tbl, 'DELETE') AS can_delete
       FROM unnest($1::text[]) AS tbl`,
      [APP_TABLES],
    );
    const missingPrivileges = (privilegeResult.rows as Array<{
      table_name: string; can_select: boolean; can_insert: boolean; can_update: boolean; can_delete: boolean;
    }>).flatMap((row) => {
      const missing = (["select", "insert", "update", "delete"] as const).filter(
        (priv) => !row[`can_${priv}` as const],
      );
      return missing.length > 0 ? [`${row.table_name}(${missing.join(", ")})`] : [];
    });

    const schemaReady = missingColumns.length === 0 && missingConstraints.length === 0 && missingPrivileges.length === 0;

    return {
      connected: true,
      schemaReady,
      category: schemaReady ? "ok" : "schema_incomplete",
      missingColumns,
      missingConstraints,
      missingPrivileges,
    };
  } catch (error) {
    console.error("[DatabaseHealth] Connectivity check failed:", error instanceof Error ? error.message : error);
    return {
      connected: false,
      schemaReady: false,
      category: "database_unreachable",
      missingColumns: [],
      missingConstraints: [],
      missingPrivileges: [],
    };
  } finally {
    client?.release();
  }
}
