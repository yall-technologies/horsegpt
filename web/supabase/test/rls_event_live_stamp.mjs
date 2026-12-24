// The two marks of a live event (migration 20261224184000), "page.board": each half changes only with its own part, stays put when nothing did,
// and gives nothing for a draft that isn't yours or to someone signed out.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_event_live_stamp.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();
let passed = 0;
const failures = [];
const assert = (c, m) => { if (!c) throw new Error(m); };
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
async function as(role, uid) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  if (role) await db.query(`set local role ${role}`);
}
async function member() {
  await as(null);
  const email = `${randomUUID()}@example.test`;
  const { code } = await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  const id = randomUUID();
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true }]);
  return id;
}
async function setup() {
  const [owner, rider] = [await member(), await member()];
  await as(null);
  await db.query(`insert into horsegpt.producer_applications (user_id, org_name, status) values ($1, 'Sample Productions', 'approved')`, [owner]);
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: owner, role: "authenticated" })]);
  const ev = (await one(`insert into horsegpt.events (name, slug, starts_on, status, owner_id) values ('Sample Show', $1, current_date, 'live', $2) returning id`, ["st-" + randomUUID().slice(0, 8), owner])).id;
  const cl = (await one(`insert into horsegpt.classes (event_id, name, status, show_on_horsegpt) values ($1, 'Sample Class', 'open', true) returning id`, [ev])).id;
  return { owner, rider, ev, cl };
}
async function mark(uid, ev) {
  await as("authenticated", uid);
  const { m } = await one(`select horsegpt.event_live_stamp($1) m`, [ev]);
  await as(null);
  return m;
}
async function check(name, fn) {
  await db.query("begin");
  try { await fn(); passed++; console.log("ok   -", name); } catch (e) { failures.push(name); console.log("FAIL -", name, "\n      ", e.message); } finally { await db.query("rollback"); }
}

await check("the mark stays the same until the board changes, then changes for each kind of change", async () => {
  const s = await setup();
  let last = await mark(s.rider, s.ev);
  assert(last && last === await mark(s.rider, s.ev), "the mark moved with no change");
  const changes = [
    ["a result", "board", `insert into horsegpt.results (event_id, class_id, rider_name, horse_name, place, time_seconds) values ($1, $2, 'Sample Rider', 'Sample Horse', 1, 16.1)`, [s.ev, s.cl]],
    ["an office update", "board", `insert into horsegpt.event_updates (event_id, kind, message) values ($1, 'message', 'Sample note')`, [s.ev]],
    ["the arena", "board", `update horsegpt.events set arena_status = 'drag' where id = $1`, [s.ev]],
    ["a drawn entry", "board", `insert into horsegpt.entries (event_id, class_id, entrant_id, horse_name, draw_position) values ($1, $2, $3, 'Sample Horse', 1)`, [s.ev, s.cl, s.owner]],
    ["a result taken away", "board", `delete from horsegpt.results where class_id = $1`, [s.cl]],
    ["a class drawn", "page", `update horsegpt.classes set status = 'drawn' where id = $1`, [s.cl]],
    ["the event's name", "page", `update horsegpt.events set name = 'Sample Show Two' where id = $1`, [s.ev]],
  ];
  for (const [what, half, sql, p] of changes) {
    await as(null);
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: s.owner, role: "authenticated" })]);
    await db.query(sql, p);
    const now = await mark(s.rider, s.ev);
    const [page, board] = now.split(".").map((m, n) => m !== last.split(".")[n]);
    assert(page === (half === "page") && board === (half === "board"), `${what} should change only the ${half} mark`);
    last = now;
  }
});

await check("someone else's undrawn entry doesn't make every phone reload, your own does", async () => {
  const s = await setup();
  const [mine, theirs] = [await mark(s.rider, s.ev), await mark(s.owner, s.ev)];
  await as("authenticated", s.rider);
  await db.query(`insert into horsegpt.entries (event_id, class_id, horse_name) values ($1, $2, 'Sample Horse')`, [s.ev, s.cl]);
  assert(await mark(s.rider, s.ev) !== mine, "my own entry didn't change my mark");
  assert(await mark(s.owner, s.ev) === theirs, "one rider's entry changed another person's mark");
});

await check("a draft gives a stranger nothing, and signed-out people can't ask", async () => {
  const s = await setup();
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: s.owner, role: "authenticated" })]);
  await db.query(`update horsegpt.events set status = 'draft' where id = $1`, [s.ev]);
  assert(await mark(s.rider, s.ev) === null, "a stranger got a draft's mark");
  await as("anon");
  await db.query("savepoint a");
  const refused = await db.query(`select horsegpt.event_live_stamp($1)`, [s.ev]).then(() => false, () => true);
  await db.query("rollback to savepoint a");
  assert(refused, "signed-out people could ask");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
process.exit(failures.length ? 1 : 0);
