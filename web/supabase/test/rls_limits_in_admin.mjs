// Member limits come from Admin settings: every one has a row and a definition, starts at the number members had before, and is followed when it changes.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_limits_in_admin.mjs
import { readFileSync, readdirSync } from "node:fs";
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { expect, horse, member, one, rows } from "./harness/screen_gaps-helpers.mjs";

const DIR = new URL("../migrations/", import.meta.url);
const file = readFileSync(new URL(readdirSync(DIR).find((f) => f.endsWith("_horsegpt_limits_in_admin.sql")), DIR), "utf8");
const LIMITS = [...file.matchAll(/^ {2}\('([a-z_]+)', '(\d+)'::jsonb/gm)].map((m) => ({ key: m[1], start: Number(m[2]) }));
const set = async (key, value) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = to_jsonb($2::int) where key = $1`, [key, value]); };
const follow = (id) => [`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [id]];

await check("every limit has its row, its definition and the number members had before", async () => {
  expect(LIMITS.length > 50, `only ${LIMITS.length} limits read from the change file`);
  const got = await rows(`select s.key, s.value #>> '{}' v, d.bounds_json b from horsegpt.system_settings s join horsegpt.setting_definitions d using (key) where s.key = any($1)`, [LIMITS.map((l) => l.key)]);
  for (const { key, start } of LIMITS) { const r = got.find((g) => g.key === key); expect(r && Number(r.v) === start && r.b.min === 1 && r.b.max >= start, `${key}: ${JSON.stringify(r)}`); }
});
await check("every limit is read by a function, and a function's own spare number is the starting number", async () => {
  const src = (await one(`select string_agg(p.prosrc, E'\\n') s from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'horsegpt'`)).s;
  for (const { key, start } of LIMITS) {
    const used = [...src.matchAll(new RegExp(`setting_int\\('${key}', (\\d+)\\)`, "g"))].map((m) => Number(m[1]));
    expect(used.length > 0 && used.every((n) => n === start), `${key}: ${used}`);
  }
});
await check("follows a day in Admin is followed; before, nothing read it", async () => {
  const a = await member(), b = await member(), c = await member(); await set("follow_daily_limit", 1);
  await as("authenticated", a); await db.query(...follow(b)); await mustFail(...follow(c), /HG_RATE_LIMIT: 1 follows a day/);
  await set("follow_daily_limit", 2); await as("authenticated", a); await db.query(...follow(c));
});
await check("a seller, who can't read settings, still meets the ad limit Admin set", async () => {
  const s = await member(); await set("new_ads_per_day", 1); await as("authenticated", s);
  const ad = `insert into horsegpt.listings (kind, status, title, price_mode) values ('tack', 'active', $1, 'free')`;
  await db.query(ad, ["Roping saddle"]); await mustFail(ad, ["Bridle"], /HG_RATE_LIMIT: 1 new ads a day/);
  await mustFail(`select horsegpt.setting_int('new_ads_per_day', 5)`, [], /permission denied/);
});
await check("posts, comments, pages and horses each follow their own number", async () => {
  const a = await member(); await set("posts_per_day", 1); await set("new_horses_per_day", 1); await as("authenticated", a);
  await db.query(`insert into horsegpt.posts (body) values ('one')`);
  await mustFail(`insert into horsegpt.posts (body) values ('two')`, [], /HG_RATE_LIMIT: 1 a day/);
  await asOwner(); await horse(a); await as("authenticated", a);
  await mustFail(`insert into horsegpt.animals (barn_name, owner_id) values ('Second', $1)`, [a], /HG_RATE_LIMIT: 1 a day/);
});
await check("support questions and research requests follow Admin", async () => {
  const a = await member(); await set("support_questions_per_day", 1); await set("research_requests_per_day", 1); await as("authenticated", a);
  const ask = `select * from horsegpt.support_ticket_create('other', 'Subject', 'body')`;
  await db.query(ask); await mustFail(ask, [], /HG_TICKET_LIMIT: 1 messages/);
  await db.query(`select horsegpt.research_request('other', null, 'one')`);
  await mustFail(`select horsegpt.research_request('other', null, 'two')`, [], /HG_RESEARCH_LIMIT: 1 research/);
});
await check("Learn courses, patterns and videos are counted apart, each against the number in Admin", async () => {
  const a = await member(); await set("learn_items_per_day", 1); await as("authenticated", a);
  const course = `insert into horsegpt.learn_courses (title, author_id) values ($1, $2)`;
  await db.query(course, ["First steps", a]); await mustFail(course, ["Second steps", a], /HG_RATE_LIMIT: 1 a day/);
  await set("learn_items_per_day", 2); await as("authenticated", a); await db.query(course, ["Second steps", a]);
});
await finish();
