import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import pg from "pg";
import { signUpMember, sql } from "./helpers";
// @ts-expect-error plain .mjs with no types: the same sample barn the dev stand-in serves (scripts/mock-w2b.mjs)
import { w2bTables } from "../../scripts/mock-w2b.mjs";

// The deeper barn-care tests (feed board, slow switch, rounds history, barn map, team) were written against a sample barn
// "Cedar Draw" with five horses, plans, ticks, stock, tack, chores and shifts. In CI there is no stand-in, so this puts the
// very same rows (scripts/mock-w2b.mjs makes them) into the real test database for a fresh member, with new ids.
const HORSES: Record<string, string> = { dash: "Dash", rio: "Rio", pepper: "Pepper", tuff: "Tuff", blue: "Blue" };
const OLD: Record<string, string> = {
  dash: "11111111-1111-4111-8111-000000000001", rio: "11111111-1111-4111-8111-000000000002", pepper: "11111111-1111-4111-8111-000000000003",
  tuff: "11111111-1111-4111-8111-000000000004", blue: "11111111-1111-4111-8111-000000000005", hand: "22222222-2222-4222-8222-000000000009",
};
// Parents first, so the foreign keys hold.
const ORDER = ["checklists", "checklist_ticks", "barn_places", "place_assignments", "turnout_groups", "feed_plans", "feed_items", "feed_ticks", "inventory_items",
  "equipment", "time_entries", "barn_messages", "calendar_events", "calendar_occurrences", "care_records"];

async function insertRows(db: pg.Client, table: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const { rows: cols } = await db.query(
    `select column_name, data_type, is_generated from information_schema.columns where table_schema = 'horsegpt' and table_name = $1`, [table]);
  const meta = new Map(cols.map((c) => [c.column_name as string, c]));
  for (const row of rows) {
    const keys = Object.keys(row).filter((k) => meta.has(k) && meta.get(k).is_generated !== "ALWAYS");
    const vals = keys.map((k) => { const v = row[k]; return meta.get(k).data_type === "jsonb" && v !== null ? JSON.stringify(v) : v; });
    await db.query(`insert into horsegpt.${table} (${keys.map((k) => `"${k}"`).join(",")}) values (${keys.map((_, i) => `$${i + 1}`).join(",")})`, vals);
  }
}

/** A fresh signed-in member who owns "Cedar Draw" with the sample barn, plus a second member "Sample H." on the team. Returns the horse to use. */
export async function seedCedarDraw(page: Page, tag: string): Promise<string> {
  const email = await signUpMember(page, tag);
  const helperCtx = await page.context().browser()!.newContext();
  const helperEmail = await signUpMember(await helperCtx.newPage(), `${tag}-h`);
  await helperCtx.close();
  const [owner] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  const [helper] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [helperEmail]);
  await sql(`update horsegpt.accounts set first_name = 'Sample', last_name = 'Helper' where user_id = $1`, [helper.id]);
  const barnId = randomUUID();
  await sql(`insert into horsegpt.profiles (id, kind, slug, name, owner_id) values ($1, 'farm', $2, 'Cedar Draw', $3)`, [barnId, `cedar-draw-${tag}-${Date.now()}`, owner.id]);
  await sql(`insert into horsegpt.barn_members (barn_id, user_id, role, can_see_health, can_see_money, can_edit, accepted_at) values ($1, $2, 'staff', true, false, true, now())`, [barnId, helper.id]);
  const ids: Record<string, string> = { hand: helper.id };
  for (const k of Object.keys(HORSES)) {
    ids[k] = randomUUID();
    await sql(`insert into horsegpt.animals (id, owner_id, farm_id, name, sex) values ($1, $2, $3, $4, 'gelding')`, [ids[k], owner.id, barnId, HORSES[k]]);
  }
  const t = w2bTables(owner.id, "normal", barnId) as Record<string, Record<string, unknown>[]>;
  const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres" });
  await db.connect();
  try {
    for (const table of ORDER) {
      let json = JSON.stringify(t[table] ?? []);
      for (const k of Object.keys(ids)) json = json.replaceAll(OLD[k], ids[k]);
      await insertRows(db, table, JSON.parse(json));
    }
  } finally { await db.end(); }
  await page.context().addCookies([{ name: "tz", value: "America/Chicago", url: process.env.BASE_URL ?? "http://localhost:3000" }]);
  return "Pepper";
}
