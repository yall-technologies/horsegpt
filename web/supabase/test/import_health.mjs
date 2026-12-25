// The Imports screen's function on a scratch database: right key only, one line per source, open alerts named.
// Usage: DATABASE_URL=<scratch db> node supabase/test/import_health.mjs
import { readFileSync } from "node:fs";
import pg from "pg";

const db = new pg.Client(process.env.DATABASE_URL);
await db.connect();
const file = (name) => readFileSync(new URL(`../yalls-backend/${name}`, import.meta.url), "utf8");
const check = (ok, what) => { console.log(`${ok ? "PASS" : "FAIL"} ${what}`); if (!ok) process.exitCode = 1; };
const health = () => db.query("select * from public.horsegpt_import_health('right')");
const refused = (sql) => db.query(sql).then(() => false, (e) => e.code);

await db.query(`do $$ begin create role anon; exception when duplicate_object then null; end $$;
  do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
  do $$ begin create role service_role; exception when duplicate_object then null; end $$;
  create schema horsegpt_read; create function horsegpt_read.ok_admin(p text) returns boolean language sql as $f$ select p = 'right' $f$;
  create schema pipeline;
  create view pipeline.source_health as select * from (values
    ('a', 'Source A', true, 'a', 'ok', now() - interval '2 days', now() - interval '1 day', ''),
    ('b', 'Source B', true, null, null, null::timestamptz, now(), ''),
    ('c', 'Source C', true, 'c', 'ok', now(), now() + interval '7 days', 'quality_failed')
  ) v (slug, name, enabled, client_module, last_status, last_finished_at, next_pull_at, open_alerts)`);
await db.query(file("20261225_import_health.sql"));
check(await refused("select * from public.horsegpt_import_health('wrong')") === "42501", "a wrong key is refused");
const { rows } = await health();
check(rows.map((r) => r.slug).join() === "c,a,b", "newest load first, never loaded last");
check(rows[2].has_loader === false && rows[0].open_alerts === "quality_failed", "says which has no loader and what needs a look");
await db.query("set role anon");
check((await health()).rows.length === 3, "the site's public role may ask, with the key");
check(await refused("select * from pipeline.source_health") === "42501", "and can't read the list itself");
await db.query("reset role");
await db.query(file("UNDO_20261225_import_health.sql"));
check(await refused("select * from public.horsegpt_import_health('right')") === "42883", "the undo takes it away");
await db.end();
