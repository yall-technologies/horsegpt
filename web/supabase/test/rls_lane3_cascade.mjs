// Lane 3: owner history stays append-only, claim and Coggins reject strangers, cascades are idempotent.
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

async function user(email) {
  const code = (await db.query(
    "insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code",
    [email],
  )).rows[0].code;
  const id = randomUUID();
  await db.query(
    "insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)",
    [id, email, { invite_code: code, first_name: "Lane", last_name: "Three", residence_state: "TX", is_18_plus: true }],
  );
  return id;
}

async function horse(owner, name, token) {
  const { rows } = await db.query(
    `insert into horsegpt.animals (owner_id, name, visibility, claim_status, claim_token, current_owner)
     values ($1, $2, 'members', 'unclaimed', $3, 'Original owner') returning id`,
    [owner, name, token],
  );
  return rows[0].id;
}

await check("stablebook_record_owner keeps current_owner", async () => {
  const owner = await user("lane3-owner@example.test");
  const animal = await horse(owner, "G4 HORSE", "tok-g4");
  await as("authenticated", owner);
  await db.query("select horsegpt.stablebook_record_owner($1, 'Next owner', current_date, 'papers')", [animal]);
  await db.query("reset role");
  const { rows } = await db.query("select current_owner from horsegpt.animals where id = $1", [animal]);
  if (rows[0].current_owner !== "Original owner") throw new Error("current_owner was overwritten");
  const hist = await db.query("select owner_name from horsegpt.stablebook_owner_history where animal_id = $1", [animal]);
  if (hist.rows[0]?.owner_name !== "Next owner") throw new Error("owner history missing");
});

await check("hydrate and coggins reject a non-owner", async () => {
  const owner = await user("lane3-claim-owner@example.test");
  const stranger = await user("lane3-stranger@example.test");
  const animal = await horse(owner, "CLAIM HORSE", "tok-claim");
  await as("authenticated", stranger);
  let hydrateFailed = false;
  try {
    await db.query("select horsegpt.lane3_hydrate_on_claim($1, $2, $3)", [stranger, animal, "wrong-token"]);
  } catch {
    hydrateFailed = true;
  }
  if (!hydrateFailed) throw new Error("stranger hydrated an unclaimed horse");
  let cogginsFailed = false;
  try {
    await db.query("select horsegpt.vetvault_save_coggins_photo($1, 'Coggins', 'note', null)", [animal]);
  } catch {
    cogginsFailed = true;
  }
  if (!cogginsFailed) throw new Error("stranger filed Coggins");
});

await check("owner can hydrate with the claim token and cascades stay idempotent", async () => {
  const owner = await user("lane3-cascade@example.test");
  const animal = await horse(owner, "CASCADE HORSE", "tok-cascade");
  await as("authenticated", owner);
  await db.query("select horsegpt.lane3_hydrate_on_claim($1, $2, $3)", [owner, animal, "tok-cascade"]);
  await db.query("select horsegpt.lane3_coggins_cascade($1)", [animal]);
  await db.query("select horsegpt.lane3_registration_cascade($1)", [animal]);
  await db.query("insert into horsegpt.brandbook_marks (owner_id, animal_id, brand_label, status) values ($1, $2, 'Bar S', 'recorded')", [owner, animal]);
  await db.query("select horsegpt.lane3_brand_cascade($1)", [animal]);
  const first = await db.query(
    `select
       (select count(*)::int from horsegpt.lane3_cascade_events where animal_id = $1) as events,
       (select count(*)::int from horsegpt.vetvault_records where animal_id = $1 and title = 'Coggins cascade') as coggins,
       (select count(*)::int from horsegpt.stablebook_profiles where animal_id = $1) as profiles,
       (select count(*)::int from horsegpt.lane3_cascade_log where animal_id = $1) as logs`,
    [animal],
  );
  await db.query("select horsegpt.lane3_coggins_cascade($1)", [animal]);
  await db.query("select horsegpt.lane3_registration_cascade($1)", [animal]);
  await db.query("select horsegpt.lane3_brand_cascade($1)", [animal]);
  const second = await db.query(
    `select
       (select count(*)::int from horsegpt.lane3_cascade_events where animal_id = $1) as events,
       (select count(*)::int from horsegpt.vetvault_records where animal_id = $1 and title = 'Coggins cascade') as coggins,
       (select count(*)::int from horsegpt.stablebook_profiles where animal_id = $1) as profiles,
       (select count(*)::int from horsegpt.lane3_cascade_log where animal_id = $1) as logs`,
    [animal],
  );
  if (first.rows[0].events < 10) throw new Error("coggins cascade skipped a downstream app");
  if (first.rows[0].coggins !== 1 || first.rows[0].profiles < 1) throw new Error("cascade wrote no downstream rows");
  if (JSON.stringify(first.rows[0]) !== JSON.stringify(second.rows[0])) throw new Error("second cascade duplicated rows");
  const synced = await db.query("select claim_status, owner_id from horsegpt.animals where id = $1", [animal]);
  if (synced.rows[0].claim_status !== "claimed" || synced.rows[0].owner_id !== owner) throw new Error("claim status not synced");
});

await db.end();
if (failures.length) {
  console.log(`${passed} passed, ${failures.length} failed`);
  process.exit(1);
}
console.log(`${passed} passed`);
