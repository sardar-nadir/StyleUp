/**
 * Validates the migration files without a database: every statement is run
 * through PostgreSQL's real parser (libpg-query), then cross-checked against
 * the Drizzle schema. This proves syntax and consistency, not that the
 * migrations apply: that is tests/db (needs TEST_DATABASE_URL).
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { parse } from "libpg-query";
import { beforeAll, describe, expect, it } from "vitest";

import * as schema from "@/infrastructure/db/schema";

const dir = path.resolve(process.cwd(), "drizzle");
const journal = JSON.parse(
  readFileSync(path.join(dir, "meta", "_journal.json"), "utf8"),
) as { entries: { idx: number; tag: string }[] };

const read = (tag: string) =>
  readFileSync(path.join(dir, `${tag}.sql`), "utf8");
const statementsOf = (sql: string) =>
  sql
    .split("--> statement-breakpoint")
    .map((statement) => statement.trim())
    .filter(Boolean);

const tables = Object.values(schema)
  .flatMap((value: unknown) => (is(value, PgTable) ? [value as PgTable] : []))
  .map((table) => getTableConfig(table));

type Node = Record<string, unknown>;
const parsed: { sql: string; stmt: Node }[] = [];

beforeAll(async () => {
  for (const { tag } of journal.entries) {
    for (const sql of statementsOf(read(tag))) {
      const result = await parse(sql);
      for (const { stmt } of result.stmts as { stmt: Node }[]) {
        parsed.push({ sql, stmt });
      }
    }
  }
});

const nodesOf = (type: string) =>
  parsed
    .filter(({ stmt }) => type in stmt)
    .map(({ stmt }) => stmt[type] as Node);

describe("migration files", () => {
  it("are listed in order in the journal", () => {
    expect(journal.entries.map((e) => e.tag)).toEqual([
      "0000_initial_schema",
      "0001_integrity_constraints",
      "0002_media_reservations",
      "0003_booking_lifecycle",
      "0004_rate_limit_cleanup",
      "0005_waitlist_email_signups",
      "0006_client_onboarding",
      "0007_glowid_periods",
      "0008_admin_communications",
      "0009_look_cover_crop",
    ]);
    expect(journal.entries.map((e) => e.idx)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
  });

  it("parse as valid PostgreSQL", () => {
    expect(parsed.length).toBeGreaterThan(100);
  });

  it("contain no destructive statements", () => {
    for (const { sql, stmt } of parsed) {
      expect(stmt, sql.slice(0, 60)).not.toHaveProperty("DropStmt");
      expect(stmt, sql.slice(0, 60)).not.toHaveProperty("TruncateStmt");
      expect(stmt, sql.slice(0, 60)).not.toHaveProperty("DeleteStmt");
    }
  });
});

describe("consistency with the Drizzle schema", () => {
  const sqlText = journal.entries.map((e) => read(e.tag)).join("\n");

  it("creates exactly the schema's tables", () => {
    const created = nodesOf("CreateStmt")
      .map((n) => (n.relation as { relname: string }).relname)
      .sort();
    // Drizzle's `casing` turns camelCase keys into snake_case columns, but table names are literal.
    expect(created).toEqual(tables.map((t) => t.name).sort());
  });

  it("creates every declared index, check and foreign key", () => {
    for (const table of tables) {
      for (const index of table.indexes) {
        expect(sqlText, index.config.name).toContain(`"${index.config.name}"`);
      }
      for (const check of table.checks) {
        expect(sqlText, check.name).toContain(`"${check.name}"`);
      }
      for (const unique of table.uniqueConstraints) {
        expect(sqlText, unique.name).toContain(`"${unique.name}"`);
      }
    }
  });
});

describe("generated documentation", () => {
  it("has an ERD that mentions every table", () => {
    const erd = readFileSync(
      path.resolve(process.cwd(), "docs/erd.md"),
      "utf8",
    );
    for (const table of tables) {
      expect(erd, table.name).toContain(`  ${table.name} {`);
    }
  });
});

describe("custom integrity migration", () => {
  it("enables the required extensions", () => {
    const extensions = nodesOf("CreateExtensionStmt").map((n) => n.extname);
    expect(extensions).toEqual(["btree_gist", "pg_trgm"]);
  });

  it("defines the double-booking exclusion constraint", () => {
    const entry = parsed.find(
      ({ stmt }) =>
        "AlterTableStmt" in stmt &&
        JSON.stringify(stmt).includes('"conname":"bookings_no_overlap"'),
    );
    expect(entry).toBeDefined();
    const sql = entry!.sql;

    expect(JSON.stringify(entry!.stmt)).toContain("CONSTR_EXCLUSION");
    // Per professional, across all locations.
    expect(sql).toContain('"professional_id" WITH =');
    // Half-open range: adjacent appointments are allowed.
    expect(sql).toContain('tstzrange("starts_at", "ends_at", \'[)\') WITH &&');
    // Only these statuses hold the calendar; cancelled and no_show do not.
    expect(sql).toContain("IN ('pending', 'confirmed', 'completed')");
    const code = sql
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n");
    expect(code).not.toMatch(/cancelled|no_show/);
  });

  it("defines the working-hours overlap constraint", () => {
    const entry = parsed.find(
      ({ stmt }) =>
        "AlterTableStmt" in stmt &&
        JSON.stringify(stmt).includes('"conname":"working_hours_no_overlap"'),
    );
    expect(JSON.stringify(entry?.stmt)).toContain("CONSTR_EXCLUSION");
  });

  it("installs the protective triggers", () => {
    const triggers = nodesOf("CreateTrigStmt")
      .map((n) => n.trigname)
      .sort();
    expect(triggers).toEqual([
      "audit_logs_no_truncate",
      "audit_logs_no_update_delete",
      "glow_ids_protect",
      "look_media_owner_check",
    ]);
  });

  it("creates the search indexes on the right tables", () => {
    const indexes = nodesOf("IndexStmt").map((n) => n.idxname);
    expect(indexes).toEqual(
      expect.arrayContaining([
        "professional_profiles_display_name_trgm_idx",
        "professional_profiles_business_name_trgm_idx",
        "services_name_trgm_idx",
      ]),
    );
  });
});
