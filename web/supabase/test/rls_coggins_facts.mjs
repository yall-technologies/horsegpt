// Lab test lines (20261226090000): next year's Coggins is no disagreement with last year's; two foaling dates still are.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_coggins_facts.mjs
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();
const HORSE = "00000000-0000-4000-8000-000000000c09";
const LIMITS = { coggins_pdf_pages: 4, coggins_pdf_letters: 20_000, coggins_pdf_enough: 120 };
const statuses = async (field, values) => {
  for (const value of values) await db.query(`insert into horsegpt.facts (subject_kind, subject_id, field, value, source_kind) values ('animal', $1, $2, $3, 'user')`, [HORSE, field, value]);
  return (await db.query(`select status from horsegpt.facts where subject_id = $1 and field = $2 order by value`, [HORSE, field])).rows.map((r) => r.status);
};
const same = (got, want, name) => {
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${name}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);
  console.log("ok   -", name);
};
try {
  await db.query("begin");
  same(await statuses("care.test_date", ["2025-11-02", "2026-11-02"]), ["current", "current"], "two yearly Coggins both stand");
  same(await statuses("horse.foal_date", ["2017-03-01", "2018-03-01"]), ["disputed", "disputed"], "two foaling dates still disagree");
  const { rows } = await db.query(`select key, value from horsegpt.system_settings where key like 'coggins_pdf_%'`);
  same(Object.fromEntries(rows.map((r) => [r.key, r.value]).sort()), Object.fromEntries(Object.entries(LIMITS).sort()), "the three PDF limits start where the code had them");
} finally {
  await db.query("rollback");
  await db.end();
}
