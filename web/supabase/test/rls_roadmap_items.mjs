// Row-level security, single-active-build lock, and DONE_LIVE gate trigger tests for horsegpt.roadmap_items.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_roadmap_items.mjs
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
  try {
    await fn();
    passed++;
    console.log("ok   -", name);
  } catch (e) {
    failures.push(name);
    console.log("FAIL -", name, "\n      ", e.message);
  } finally {
    await db.query("rollback");
  }
}

async function as(role, uid) {
  await db.query("reset role");
  await db.query("select set_config('request.jwt.claims', $1, true)", [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}

async function mustFail(sql, params, pattern) {
  await db.query("savepoint s");
  try {
    await db.query(sql, params);
  } catch (e) {
    await db.query("rollback to savepoint s");
    if (pattern && !pattern.test(e.message)) throw new Error(`failed for the wrong reason: ${e.message}`);
    return;
  }
  throw new Error(`expected failure but it worked: ${sql}`);
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function makeUser(isAdmin = false) {
  const email = `${randomUUID()}@example.test`;
  const inv = await db.query(
    "insert into horsegpt.invite_links (invitee_email_hash, created_by) values (horsegpt.email_hash($1), null) returning code",
    [email]
  );
  const uid = randomUUID();
  const meta = { invite_code: inv.rows[0].code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true };
  await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [uid, email, meta]);
  if (isAdmin) {
    await db.query("insert into horsegpt.admins (user_id) values ($1)", [uid]);
  }
  return uid;
}

await check("three_way_match_ro can read roadmap rows; anon still cannot", async () => {
  await db.query("reset role");
  await db.query("set local role three_way_match_ro");
  const seen = await db.query("select count(*)::int as n from horsegpt.roadmap_items");
  assert(seen.rows[0].n >= 909, `match readonly login must see seeded rows, got ${seen.rows[0].n}`);
  await db.query("reset role");
  await as("anon", null);
  await mustFail("select id from horsegpt.roadmap_items limit 1", [], /permission denied/i);
});

await check("non-admin and anon cannot read or mutate horsegpt.roadmap_items", async () => {
  const member = await makeUser(false);
  await as("anon", null);
  await mustFail("select id from horsegpt.roadmap_items limit 1", [], /permission denied/i);

  await as("authenticated", member);
  const res = await db.query("select count(*)::int as n from horsegpt.roadmap_items");
  assert(res.rows[0].n === 0, `expected 0 rows for non-admin, got ${res.rows[0].n}`);
  await mustFail(
    "select * from horsegpt.studio_create_roadmap_item($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    ["S-T-01", 99001, "P0", "Member attempt", "", "drive:HorseGPT_wave_1_checklist/test", "story", null, "Trying as member"],
    /Only an admin/i
  );
});

await check("admin reads seeded rows (incl. PARKED), uq_one_active_build blocks 2nd active, and DONE_LIVE trigger blocks until 5 gates + SHA", async () => {
  const admin = await makeUser(true);
  await as("authenticated", admin);

  const countRes = await db.query("select count(*)::int as n from horsegpt.roadmap_items");
  assert(countRes.rows[0].n >= 909, `expected >= 909 seeded rows, got ${countRes.rows[0].n}`);

  const parkedRes = await db.query("select count(*)::int as n from horsegpt.roadmap_items where status = 'PARKED'");
  assert(parkedRes.rows[0].n === 224, `expected 224 PARKED rows, got ${parkedRes.rows[0].n}`);

  const activeRes = await db.query("select item_id from horsegpt.roadmap_items where status = 'ACTIVE_BRANCH'");
  assert(activeRes.rows.length === 1 && activeRes.rows[0].item_id === "S-0-04-99", "expected exactly 1 active build S-0-04-99");

  await mustFail(
    "select * from horsegpt.studio_create_roadmap_item($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    ["S-T-BAD-CIT", 99002, "P0", "Bad citation", "", "http://example.com", "story", null, "Testing bad citation"],
    /source_citation/i
  );

  const created = await db.query(
    "select * from horsegpt.studio_create_roadmap_item($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    ["S-T-02", 99003, "P0", "Test build item", "spec", "git-tag:archive/blueprint/roadmap-20261219", "story", null, "Create test item"]
  );
  const id = created.rows[0].id;
  assert(created.rows[0].status === "IDEA_BACKLOG", "new item must start in IDEA_BACKLOG");

  await mustFail(
    "select * from horsegpt.studio_update_roadmap_item($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    [id, "ACTIVE_BRANCH", false, false, false, false, false, null, "Attempt second active build"],
    /uq_one_active_build|duplicate key/i
  );

  await mustFail(
    "select * from horsegpt.studio_update_roadmap_item($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    [id, "DONE_LIVE", true, true, true, true, false, "8d5cdaac6ffae82fd44bf257b1aeaebbba70f02c", "Missing 5th gate"],
    /HG_GATE_LOCKED/i
  );

  await mustFail(
    "select * from horsegpt.studio_update_roadmap_item($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    [id, "DONE_LIVE", true, true, true, true, true, "", "Missing commit SHA"],
    /HG_GATE_LOCKED/i
  );

  const done = await db.query(
    "select * from horsegpt.studio_update_roadmap_item($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    [id, "DONE_LIVE", true, true, true, true, true, "8d5cdaac6ffae82fd44bf257b1aeaebbba70f02c", "Verified live on main"]
  );
  assert(done.rows[0].status === "DONE_LIVE", "expected DONE_LIVE");
  assert(done.rows[0].live_commit_sha === "8d5cdaac6ffae82fd44bf257b1aeaebbba70f02c", "expected normalized SHA");
});

await db.end();
console.log(`rls_roadmap_items: ${passed} passed, ${failures.length} failed`);
if (failures.length > 0) process.exit(1);
