// Riding tools (group d): row-level security tests, run AS the signed-in role ("authenticated" with a JWT subject)
// and as anon, never as the service key. Each check runs in a rolled-back transaction.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_riding.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
async function check(name, fn) {
  await db.query("begin");
  try { await fn(); passed++; console.log("ok   -", name); }
  catch (e) { failures.push(name); console.log("FAIL -", name, "\n      ", e.message); }
  finally { await db.query("rollback"); }
}
async function as(role, uid) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}
const asOwner = () => db.query("reset role");
async function mustFail(sql, params, pattern) {
  await db.query("savepoint s");
  try { await db.query(sql, params); }
  catch (e) {
    await db.query("rollback to savepoint s");
    if (pattern && !pattern.test(e.message)) throw new Error(`failed for the wrong reason: ${e.message}`);
    return;
  }
  throw new Error(`expected failure but it worked: ${sql}`);
}
async function member() {
  const email = `${randomUUID()}@example.test`;
  const code = (await db.query(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email])).rows[0].code;
  const id = randomUUID();
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Sample", last_name: "Rider", residence_state: "TX", is_18_plus: true }]);
  return id;
}
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const cnt = async (sql, p = []) => Number((await db.query(sql, p)).rows[0].n);
function eq(got, want, msg) { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${msg}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); }

const TABLES = ["member_settings", "goals", "goal_logs", "arena_layouts", "horse_limits", "horse_uses"];

// O owns horse Dash and has one of everything; X is another member with their own horse.
async function world() {
  await asOwner();
  const O = await member(), X = await member();
  await as("authenticated", O);
  const dash = (await one(`insert into horsegpt.animals (name, barn_name, visibility) values ('SAMPLE HORSE', 'Dash', 'members') returning id`)).id;
  await db.query(`insert into horsegpt.member_settings (weight_unit, temp_unit, barn_label, barn_lat, barn_lon) values ('kg', 'C', 'Sample barn', 32.75, -97.8)`);
  const goal = (await one(`insert into horsegpt.goals (title, target, period, counts, animal_id) values ('Ride 5 days a week', 5, 'week', 'days', $1) returning id`, [dash])).id;
  const log = (await one(`insert into horsegpt.goal_logs (goal_id, on_date) values ($1, current_date) returning id`, [goal])).id;
  const layout = (await one(`insert into horsegpt.arena_layouts (name, kind, width, length, elements) values ('Cloverleaf', 'barrels', 150, 250, '[{"id":"b1","type":"barrel","x":30,"y":100,"rot":0}]') returning id`)).id;
  await db.query(`insert into horsegpt.horse_limits (animal_id, max_rides_day) values ($1, 3)`, [dash]);
  const use = (await one(`insert into horsegpt.horse_uses (animal_id, minutes, rider) values ($1, 45, 'Beginner group') returning id`, [dash])).id;
  await as("authenticated", X);
  const xh = (await one(`insert into horsegpt.animals (name, visibility) values ('OTHER HORSE', 'members') returning id`)).id;
  return { O, X, dash, goal, log, layout, use, xh };
}

await check("every new table has row-level security on and forced", async () => {
  await asOwner();
  const r = (await db.query(`select relname, relrowsecurity, relforcerowsecurity from pg_class where relnamespace = 'horsegpt'::regnamespace and relname = any ($1)`, [TABLES])).rows;
  eq(r.length, TABLES.length, "tables found");
  for (const t of r) if (!t.relrowsecurity || !t.relforcerowsecurity) throw new Error(`${t.relname} not forced`);
});

await check("anon has no grants on any new table or the helper function", async () => {
  await asOwner();
  for (const t of TABLES) {
    const g = await one(`select has_table_privilege('anon', 'horsegpt.' || $1, 'select') s, has_table_privilege('anon', 'horsegpt.' || $1, 'insert') i`, [t]);
    if (g.s || g.i) throw new Error(`anon can touch ${t}`);
  }
  const f = await one(`select has_function_privilege('anon', 'horsegpt.owns_animal(uuid)', 'execute') e`);
  if (f.e) throw new Error("anon can run owns_animal");
});

await check("anon can't read or write", async () => {
  await world();
  await as("anon", null);
  for (const t of TABLES) await mustFail(`select * from horsegpt.${t}`, [], /permission denied/);
  await mustFail(`insert into horsegpt.goals (title, target, user_id) values ('x', 1, gen_random_uuid())`, [], /permission denied/);
});

await check("owner sees and changes their own rows", async () => {
  const w = await world();
  await as("authenticated", w.O);
  for (const t of TABLES) eq(await cnt(`select count(*) n from horsegpt.${t}`), 1, `${t} rows`);
  await db.query(`update horsegpt.goals set target = 4 where id = $1`, [w.goal]);
  eq((await one(`select target from horsegpt.goals where id = $1`, [w.goal])).target, 4, "goal updated");
  await db.query(`update horsegpt.arena_layouts set name = 'Renamed' where id = $1`, [w.layout]);
  await db.query(`update horsegpt.member_settings set temp_unit = 'F'`);
  await db.query(`delete from horsegpt.horse_uses where id = $1`, [w.use]);
  eq(await cnt(`select count(*) n from horsegpt.horse_uses`), 0, "use deleted");
  await db.query(`delete from horsegpt.goals where id = $1`, [w.goal]);
  eq(await cnt(`select count(*) n from horsegpt.goal_logs`), 0, "logs go with the goal");
});

await check("a stranger sees none of it and can't change or delete it", async () => {
  const w = await world();
  await as("authenticated", w.X);
  for (const t of TABLES) eq(await cnt(`select count(*) n from horsegpt.${t}`), 0, `${t} visible to stranger`);
  const r1 = await db.query(`update horsegpt.goals set title = 'hacked' where id = $1`, [w.goal]);
  const r2 = await db.query(`delete from horsegpt.arena_layouts where id = $1`, [w.layout]);
  const r3 = await db.query(`update horsegpt.member_settings set barn_lat = 0, barn_lon = 0`);
  eq([r1.rowCount, r2.rowCount, r3.rowCount], [0, 0, 0], "rows changed by stranger");
  await asOwner();
  eq((await one(`select title from horsegpt.goals where id = $1`, [w.goal])).title, "Ride 5 days a week", "goal untouched");
});

await check("a stranger can't log against someone else's goal or horse", async () => {
  const w = await world();
  await as("authenticated", w.X);
  await mustFail(`insert into horsegpt.goal_logs (goal_id) values ($1)`, [w.goal], /row-level security/);
  await mustFail(`insert into horsegpt.horse_uses (animal_id) values ($1)`, [w.dash], /row-level security/);
  await mustFail(`insert into horsegpt.horse_limits (animal_id, max_rides_day) values ($1, 9)`, [w.dash], /row-level security|duplicate/);
  await mustFail(`insert into horsegpt.goals (title, target, animal_id) values ('x', 1, $1)`, [w.dash], /row-level security/);
});

await check("nobody can write rows in someone else's name", async () => {
  const w = await world();
  await as("authenticated", w.X);
  await mustFail(`insert into horsegpt.goals (user_id, title, target) values ($1, 'x', 1)`, [w.O], /row-level security/);
  await mustFail(`insert into horsegpt.arena_layouts (user_id, name, width, length) values ($1, 'x', 100, 100)`, [w.O], /row-level security/);
  await mustFail(`insert into horsegpt.member_settings (user_id) values ($1)`, [w.O], /row-level security|duplicate/);
  await as("authenticated", w.O);
  await mustFail(`update horsegpt.goals set user_id = $1 where id = $2`, [w.X, w.goal], /row-level security/);
});

await check("checks keep bad values out", async () => {
  const w = await world();
  await as("authenticated", w.O);
  await mustFail(`update horsegpt.member_settings set weight_unit = 'stone'`, [], /check/);
  await mustFail(`update horsegpt.member_settings set barn_lat = null`, [], /check/);
  await mustFail(`insert into horsegpt.goals (title, target) values ('x', 0)`, [], /check/);
  await mustFail(`insert into horsegpt.arena_layouts (name, width, length, elements) values ('x', 100, 100, '{}')`, [], /check/);
  await mustFail(`insert into horsegpt.horse_uses (animal_id, minutes) values ($1, 0)`, [w.dash], /check/);
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
