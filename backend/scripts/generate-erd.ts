/**
 * Writes docs/erd.md from the Drizzle schema, so the diagram cannot drift from
 * the code. Run: npm run docs:erd. Needs no database.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";

import { is } from "drizzle-orm";
import {
  getTableConfig,
  PgTable,
  type AnyPgColumn,
  type PgTableWithColumns,
} from "drizzle-orm/pg-core";

import * as schema from "../src/infrastructure/db/schema";

type AnyTable = PgTableWithColumns<never>;
const tables = Object.values(schema)
  .flatMap((value: unknown) => (is(value, PgTable) ? [value as AnyTable] : []))
  .map((table) => getTableConfig(table))
  .sort((a, b) => a.name.localeCompare(b.name));

// Column names are schema keys (camelCase); the database uses snake_case.
const snake = (name: string) =>
  name.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);

const typeName = (column: AnyPgColumn) =>
  column
    .getSQLType()
    .replace("timestamp with time zone", "timestamptz")
    .replace("double precision", "float8")
    .replace(/\(.*\)/, "")
    .replace(/\W+/g, "_");

function uniqueSets(table: (typeof tables)[number]): string[][] {
  const sets: string[][] = [];
  const pk = table.columns.filter((c) => c.primary).map((c) => c.name);
  if (pk.length) sets.push(pk);
  for (const c of table.primaryKeys) sets.push(c.columns.map((x) => x.name));
  for (const c of table.uniqueConstraints)
    sets.push(c.columns.map((x) => x.name));
  for (const i of table.indexes) {
    if (i.config.unique && !i.config.where) {
      sets.push(
        i.config.columns.flatMap((x) =>
          "name" in x ? [x.name as string] : [],
        ),
      );
    }
  }
  for (const c of table.columns) if (c.isUnique) sets.push([c.name]);
  return sets;
}

const lines: string[] = ["erDiagram"];
const relationships: string[] = [];

for (const table of tables) {
  const fkColumns = new Set(
    table.foreignKeys.flatMap((fk) =>
      fk.reference().columns.map((c) => c.name),
    ),
  );
  const pkColumns = new Set([
    ...table.columns.filter((c) => c.primary).map((c) => c.name),
    ...table.primaryKeys.flatMap((p) => p.columns.map((c) => c.name)),
  ]);
  lines.push(`  ${table.name} {`);
  for (const column of table.columns) {
    const keys = [
      pkColumns.has(column.name) ? "PK" : "",
      fkColumns.has(column.name) ? "FK" : "",
      !pkColumns.has(column.name) && column.isUnique ? "UK" : "",
    ]
      .filter(Boolean)
      .join(",");
    lines.push(
      `    ${typeName(column)} ${snake(column.name)}${keys ? ` ${keys}` : ""}`,
    );
  }
  lines.push("  }");

  const unique = uniqueSets(table);
  for (const fk of table.foreignKeys) {
    const { columns, foreignTable } = fk.reference();
    const parent = getTableConfig(foreignTable).name;
    const names = columns.map((c) => c.name);
    const optional = columns.some((c) => !c.notNull);
    const isOne = unique.some(
      (set) => set.length > 0 && set.every((n) => names.includes(n)),
    );
    const left = optional ? "|o" : "||";
    const right = isOne ? "o|" : "o{";
    relationships.push(
      `  ${parent} ${left}--${right} ${table.name} : "${names.map(snake).join("+")}"`,
    );
  }
}

const diagram = [...lines, ...relationships].join("\n");

const doc = `# Entity-relationship diagram

Generated from the Drizzle schema by \`npm run docs:erd\`. Do not edit by hand.
${tables.length} tables. \`PK\` primary key, \`FK\` foreign key, \`UK\` unique.
Relationship labels are the foreign-key columns; a composite key shows as
\`a+b\`. \`|o\` on the parent side means the reference is optional.

Rules that a diagram cannot show (exclusion constraint, triggers, partial
indexes, check constraints) are described in [database.md](database.md).

\`\`\`mermaid
${diagram}
\`\`\`
`;

writeFileSync(path.resolve(process.cwd(), "docs/erd.md"), doc);
console.log(
  `Wrote docs/erd.md (${tables.length} tables, ${relationships.length} relationships)`,
);
