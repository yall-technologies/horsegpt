// My Horses W13 load run (stress cases ST-041 to ST-050, spec 8.2 and 11.5) on MADE-UP data only: members named
// "Load Test", horses "LOAD Horse n". Everything runs in one transaction that is rolled back, so nothing stays.
// Usage: DATABASE_URL=postgres://... node supabase/test/load/my-horses-load.mjs [search_rows]
// Prints one line per case with the measured numbers and PASS / OVER / NOT HERE (needs a service this database
// doesn't have, such as the Vercel cache or the registry backend).
import pg from "pg";

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const SEARCH_ROWS = Number(process.argv[2] ?? 1000000);
const q = (sql, p = []) => db.query(sql, p);
const ms = async (fn) => { const t = process.hrtime.bigint(); await fn(); return Number(process.hrtime.bigint() - t) / 1e6; };
const pct = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]; };
const fmt = (x) => `${x.toFixed(1)} ms`;
const out = [];
const report = (id, what, number, verdict) => { const l = `${id} ${verdict.padEnd(8)} ${what}: ${number}`; out.push(l); console.log(l); };
const as = async (uid) => { await q("reset role"); await q(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: "authenticated" })]); await q("set local role authenticated"); };
const owner = async () => { await q("reset role"); await q("select set_config('request.jwt.claims', '', true)"); };

await q("begin");
try {
  const seed = await ms(async () => {
    await q(`insert into horsegpt.invite_links (invitee_email_hash) select horsegpt.email_hash('load' || g || '@example.test') from generate_series(1, 2000) g`);
    await q(`insert into auth.users (id, email, raw_user_meta_data)
      select gen_random_uuid(), 'load' || g || '@example.test', jsonb_build_object('invite_code', i.code, 'first_name', 'Load', 'last_name', 'Test', 'residence_state', 'UT', 'is_18_plus', true)
      from generate_series(1, 2000) g join horsegpt.invite_links i on i.invitee_email_hash = horsegpt.email_hash('load' || g || '@example.test')`);
    await q(`create temp table load_users on commit drop as select row_number() over (order by email) n, id from auth.users where email like 'load%@example.test'`);
    // Made-up horses are dated two days back so the daily add limit (a real member's guard) doesn't stop the seed.
    await q(`insert into horsegpt.animals (owner_id, name, breed, foal_year, created_at)
      select (select id from load_users where n = case when g <= 500 then 1 else 2 + (g % 1999) end), 'LOAD Horse ' || g, 'Quarter Horse', 2000 + (g % 24), now() - interval '2 days'
      from generate_series(1, 10000) g`);
    await q(`create temp table load_horses on commit drop as select row_number() over (order by name) n, id from horsegpt.animals where name like 'LOAD Horse %'`);
    await q(`insert into horsegpt.animal_ties (animal_id, party_user_id, role, level, status)
      select distinct on (h.id, u.id) h.id, u.id, 'trainer', 'view', 'active'
      from generate_series(1, 100000) g join load_horses h on h.n = 1 + (g % 10000) join load_users u on u.n = 2 + ((g * 7) % 1999)
      on conflict do nothing`);
  });
  // Live tables carry planner stats (autovacuum); rows added inside this transaction don't, so take them here.
  await q("analyze horsegpt.animals; analyze horsegpt.animal_ties; analyze horsegpt.profiles; analyze horsegpt.ownership_shares");
  const ties = (await q(`select count(*)::int n from horsegpt.animal_ties t join load_horses h on h.id = t.animal_id`)).rows[0].n;
  console.log(`seeded 2,000 members, 10,000 horses, ${ties} ties in ${(seed / 1000).toFixed(1)} s`);
  const big = (await q(`select id from load_users where n = 1`)).rows[0].id;

  // ST-041: a stable with 500 horses opens My Horses: first 50 cards and the exact count.
  await as(big);
  const t041 = [];
  let count = 0;
  for (let i = 0; i < 20; i++) t041.push(await ms(async () => {
    await q(`select id, name, barn_name, breed from horsegpt.animals where owner_id = $1 and hidden_at is null order by name limit 50`, [big]);
    count = (await q(`select count(*)::int n from horsegpt.animals where owner_id = $1 and hidden_at is null`, [big])).rows[0].n;
  }));
  report("ST-041", "500-horse stable, first 50 cards + exact count, p95", `${fmt(pct(t041, 95))} (count ${count})`, pct(t041, 95) < 300 && count === 500 ? "PASS" : "OVER");

  // ST-042: 10,000 horses and 100,000 ties: access check and list read, p95, on 200 random pairs.
  await owner();
  const pairs = (await q(`select t.animal_id a, t.party_user_id u from horsegpt.animal_ties t join load_horses h on h.id = t.animal_id order by random() limit 200`)).rows;
  const t042a = []; const t042b = [];
  for (const p of pairs) {
    t042a.push(await ms(() => q(`select horsegpt.horse_level($1, $2)`, [p.a, p.u])));
    await as(p.u);
    t042b.push(await ms(() => q(`select * from horsegpt.my_horses()`)));
    await owner();
  }
  report("ST-042", "access check p95 (target under 5 ms)", fmt(pct(t042a, 95)), pct(t042a, 95) < 5 ? "PASS" : "OVER");
  report("ST-042", "My Horses list read (my_horses) as the member p95 (target under 300 ms)", fmt(pct(t042b, 95)), pct(t042b, 95) < 300 ? "PASS" : "OVER");

  // ST-043: 1,000 visits to one public horse in a minute. The Vercel cache can't be measured here; the database read is.
  const pub = (await q(`select id from load_horses where n = 1`)).rows[0].id;
  await q(`update horsegpt.animals set audience = 'public' where id = $1`, [pub]);
  const t043 = [];
  await q("set local role anon");
  for (let i = 0; i < 200; i++) t043.push(await ms(() => q(`select horsegpt.public_horse_card($1)`, [pub])));
  await owner();
  report("ST-043", "public card database read p95 (cache share needs Vercel's numbers)", fmt(pct(t043, 95)), "NOT HERE");

  // ST-044: 100 changes waiting on one phone are sent at once, each on its own.
  const mine = (await q(`select id from horsegpt.animals where owner_id = $1 limit 100`, [big])).rows.map((r) => r.id);
  await as(big);
  const t044 = await ms(async () => {
    for (const a of mine) {
      const op = (await q(`select gen_random_uuid() id`)).rows[0].id;
      await q(`select horsegpt.sync_op_begin($1, $2, 'horse_update', now())`, [op, a]);
      await q(`update horsegpt.animals set markings = 'LOAD star' where id = $1`, [a]);
      await q(`select horsegpt.sync_op_finish($1, '{"ok":true}'::jsonb)`, [op]);
    }
  });
  await owner();
  report("ST-044", "100 queued changes sent one by one (target under 10 s)", `${(t044 / 1000).toFixed(2)} s`, t044 < 10000 ? "PASS" : "OVER");

  // ST-045: 5-generation registry pedigree: the registry lives in the results backend, not this database.
  report("ST-045", "5-generation registry pedigree", "needs the registry backend", "NOT HERE");

  // ST-046: name search over many member horses (made up), 95th percentile.
  const t046seed = await ms(() => q(`insert into horsegpt.animals (owner_id, name, audience, created_at)
    select u.id, 'LOAD ' || md5(g::text), 'public', now() - interval '2 days' from generate_series(1, $1::int) g join load_users u on u.n = 2 + (g % 1999)`, [SEARCH_ROWS]));
  await q("analyze horsegpt.animals");
  const t046 = [];
  for (let i = 0; i < 50; i++) t046.push(await ms(() => q(`select * from horsegpt.public_horse_search($1)`, [`LOAD ${(i * 7919).toString(16).slice(0, 4)}`])));
  report("ST-046", `name search over ${SEARCH_ROWS.toLocaleString("en-US")} more horses p95 (target under 300 ms)`, `${fmt(pct(t046, 95))} (rows added in ${(t046seed / 1000).toFixed(0)} s)`, pct(t046, 95) < 300 ? "PASS" : "OVER");

  // ST-047: a page that owns 200 horses changes its own owners: every horse's worked-out shares rebuilt in one step.
  await owner();
  await q("savepoint st047");
  let t047 = 0; let built = true;
  try {
    const page = (await q(`insert into horsegpt.profiles (kind, slug, name, owner_id) values ('farm', 'load-page-' || substr(md5(random()::text), 1, 8), 'LOAD Page', $1) returning id`, [big])).rows[0].id;
    await q(`create temp table load_page_horses on commit drop as select id from horsegpt.animals where owner_id = $1 limit 200`, [big]);
    await q(`update horsegpt.ownership_shares set ended_on = current_date where owned_kind = 'horse' and owned_id in (select id from load_page_horses) and ended_on is null`);
    await q(`insert into horsegpt.ownership_shares (owned_kind, owned_id, holder_kind, holder_page, percent, source)
      select 'horse', id, 'page', $1, 100, 'admin' from load_page_horses`, [page]);
    t047 = await ms(() => q(`insert into horsegpt.ownership_shares (owned_kind, owned_id, holder_kind, holder_user, percent, source) values ('page', $1, 'member', $2, 100, 'admin')`, [page, big]));
  } catch (e) { built = false; console.log(`ST-047 refused: ${e.message}`); await q("rollback to savepoint st047"); }
  report("ST-047", "page owning 200 horses changes owners, worked-out shares rebuilt (target under 5 s)", built ? fmt(t047) : "refused", built && t047 < 5000 ? "PASS" : "OVER");

  // ST-048: the daily switch-over compare (inside the telemetry count) on 10,000+ horses.
  const t048 = await ms(() => q(`select horsegpt.my_horses_telemetry_roll()`));
  report("ST-048", "daily compare + all counts in one run (target inside the 15-minute window)", `${(t048 / 1000).toFixed(2)} s`, t048 < 900000 ? "PASS" : "OVER");

  // ST-049: database connections at 75 of 90 raise an Admin Studio alert.
  await q(`insert into horsegpt.telemetry_daily (day, app, measure, dim, total, n) values (current_date, 'my-horses', 'db_connections', '', 75, 1)
           on conflict (day, app, measure, dim) do update set total = 75`);
  await q(`select horsegpt.my_horses_alerts_run()`);
  const alert = (await q(`select count(*)::int n from horsegpt.admin_alerts where period_key like 'my_horses.db_connections:%'`)).rows[0].n;
  report("ST-049", "75 connections writes an alert", `${alert} alert`, alert === 1 ? "PASS" : "OVER");

  // ST-050: every new horse table is keyed by horse id, with no shared running numbers.
  const bad = (await q(`select c.table_name from information_schema.columns c
    where c.table_schema = 'horsegpt' and c.table_name in ('horse_facts', 'horse_field_locks', 'horse_lent_cards', 'horse_media', 'dna_orders', 'sync_ops', 'ownership_shares', 'chip_lookups')
      and (c.column_default like 'nextval%' or c.is_identity = 'YES')`)).rows.map((r) => r.table_name);
  report("ST-050", "new horse tables without running numbers", bad.length ? bad.join(", ") : "none use one", bad.length ? "OVER" : "PASS");
} finally {
  await q("rollback");
  await db.end();
}
