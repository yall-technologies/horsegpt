// Apply catalog-only upserts from scripts/sync_roadmap.py. Values stay parameterized.
// Never writes DONE_LIVE verification columns.
import pg from "pg";
import { readFileSync } from "node:fs";

const url = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || process.env.DB_URL;
if (!url) throw new Error("DATABASE_URL is required");
const payload = JSON.parse(readFileSync(0, "utf8"));
const catalog = ["kind", "parent_id", "sequence_order", "pillar", "title", "spec"];
const db = new pg.Client({ connectionString: url });
await db.connect();
await db.query("begin");
try {
  for (const row of payload.inserts ?? []) {
    await db.query(
      `insert into horsegpt.roadmap_items
        (item_id, kind, parent_id, sequence_order, pillar, title, spec, source_citation, status)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [row.item_id, row.kind, row.parent_id, row.sequence_order, row.pillar, row.title, row.spec, row.source_citation, row.insert_status],
    );
  }
  for (const row of payload.updates ?? []) {
    const sets = [];
    const vals = [];
    for (const key of catalog) {
      if (Object.prototype.hasOwnProperty.call(row.changes, key)) {
        vals.push(row.changes[key]);
        sets.push(`${key} = $${vals.length}`);
      }
    }
    if (!sets.length) continue;
    vals.push(row.item_id);
    await db.query(
      `update horsegpt.roadmap_items set ${sets.join(", ")} where item_id = $${vals.length}`,
      vals,
    );
  }
  await db.query("commit");
} catch (err) {
  await db.query("rollback");
  throw err;
} finally {
  await db.end();
}
