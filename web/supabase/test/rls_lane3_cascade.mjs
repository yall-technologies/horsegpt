// Lane 3: claim transfer, VetVault grants, and cascade handoffs stay in sync.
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

await check("non-owner claim token syncs animals and ident.things", async () => {
  const owner = await user("lane3-token-owner@example.test");
  const claimer = await user("lane3-token-claimer@example.test");
  const animal = await horse(owner, "TOKEN HORSE", "tok-live");
  await db.query(
    `insert into ident.things (thing_uuid, entity_type, kind, home_table, home_key, claim_status, owner_user_id)
     values ($1, 'animal', 'horse', 'horsegpt.animals', $2, 'unclaimed', $3)
     on conflict (thing_uuid) do update set claim_status = 'unclaimed', owner_user_id = excluded.owner_user_id`,
    [animal, animal, owner],
  );
  await as("authenticated", claimer);
  await db.query("select horsegpt.lane3_hydrate_on_claim($1, $2, $3)", [claimer, animal, "tok-live"]);
  await db.query("reset role");
  const synced = await db.query(
    `select a.owner_id, a.claim_status, t.owner_user_id, t.claim_status as thing_status
       from horsegpt.animals a join ident.things t on t.thing_uuid = a.id
      where a.id = $1`,
    [animal],
  );
  if (synced.rows[0].owner_id !== claimer || synced.rows[0].claim_status !== "claimed") {
    throw new Error("animals row did not transfer to the claimer");
  }
  if (synced.rows[0].owner_user_id !== claimer || synced.rows[0].thing_status !== "claimed") {
    throw new Error("ident.things drifted from animals after claim");
  }
});

await check("claim stays blocked when ident.things is disputed by someone else", async () => {
  const owner = await user("lane3-disputed-owner@example.test");
  const claimer = await user("lane3-disputed-claimer@example.test");
  const animal = await horse(owner, "DISPUTED HORSE", "tok-disputed");
  await db.query(
    `insert into ident.things (thing_uuid, entity_type, kind, home_table, home_key, claim_status, owner_user_id)
     values ($1, 'animal', 'horse', 'horsegpt.animals', $2, 'disputed', $3)
     on conflict (thing_uuid) do update set claim_status = 'disputed', owner_user_id = excluded.owner_user_id`,
    [animal, animal, owner],
  );
  await as("authenticated", claimer);
  let blocked = false;
  try {
    await db.query("select horsegpt.lane3_hydrate_on_claim($1, $2, $3)", [claimer, animal, "tok-disputed"]);
  } catch {
    blocked = true;
  }
  if (!blocked) throw new Error("disputed profile was claimed");
});

await check("unexpired grantee and barn manager can file Coggins", async () => {
  const owner = await user("lane3-vet-owner@example.test");
  const vet = await user("lane3-vet-grantee@example.test");
  const manager = await user("lane3-barn-manager@example.test");
  const expired = await user("lane3-expired-vet@example.test");
  const animal = await horse(owner, "VET HORSE", "tok-vet");
  await db.query(
    `insert into horsegpt.vetvault_access_grants (animal_id, owner_id, grantee_id, status, expires_at)
     values ($1, $2, $3, 'active', now() + interval '2 days'),
            ($1, $2, $4, 'active', now() - interval '2 days')`,
    [animal, owner, vet, expired],
  );
  await db.query(
    `insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status)
     values ($1, $2, 'barn_manager', 'manage', 'active')`,
    [animal, manager],
  );
  await as("authenticated", vet);
  const vetRow = await db.query("select horsegpt.vetvault_save_coggins_photo($1, 'Coggins', 'vet', null)", [animal]);
  if (!vetRow.rows[0].vetvault_save_coggins_photo) throw new Error("unexpired grantee could not file Coggins");
  await as("authenticated", manager);
  const mgrRow = await db.query("select horsegpt.vetvault_save_coggins_photo($1, 'Coggins', 'barn', null)", [animal]);
  if (!mgrRow.rows[0].vetvault_save_coggins_photo) throw new Error("barn manager could not file Coggins");
  await as("authenticated", expired);
  let expiredFailed = false;
  try {
    await db.query("select horsegpt.vetvault_save_coggins_photo($1, 'Coggins', 'old', null)", [animal]);
  } catch {
    expiredFailed = true;
  }
  if (!expiredFailed) throw new Error("expired grantee filed Coggins");
});

async function refused(sql, args) {
  await db.query("savepoint attempt");
  try {
    await db.query(sql, args);
  } catch (e) {
    await db.query("rollback to savepoint attempt");
    return e.message;
  }
  return null;
}

await check("claim syncs, and registration papers fill in the horse once and nothing else", async () => {
  const owner = await user("lane3-cascade@example.test");
  const animal = await horse(owner, "CASCADE HORSE", "tok-cascade");
  await as("authenticated", owner);
  await db.query("select horsegpt.lane3_hydrate_on_claim($1, $2, $3)", [owner, animal, "tok-cascade"]);
  await db.query("select horsegpt.lane3_registration_cascade($1)", [animal]);
  await db.query("select horsegpt.lane3_registration_cascade($1)", [animal]);
  await db.query("reset role");
  const { rows } = await db.query(
    `select
       (select count(*)::int from horsegpt.stablebook_profiles where animal_id = $1) as profiles,
       (select count(*)::int from horsegpt.papertrail_upload_fields where animal_id = $1 and field_key = 'registered_name') as papers,
       (select count(*)::int from horsegpt.stallionrow_public_pages where stallion_id = $1) as pages,
       (select count(*)::int from horsegpt.herdbook_animals where animal_id = $1) as herd,
       (select count(*)::int from horsegpt.brandbook_marks where animal_id = $1) as marks,
       (select count(*)::int from core.graph_edges where from_uuid = $1 and relation_type = 'handed_off') as handoffs`,
    [animal],
  );
  const got = rows[0];
  if (got.profiles !== 1 || got.papers !== 1) throw new Error(`papers not filed once: ${JSON.stringify(got)}`);
  if (got.pages || got.herd || got.marks || got.handoffs) throw new Error(`papers made records up: ${JSON.stringify(got)}`);
  const synced = await db.query("select claim_status, owner_id from horsegpt.animals where id = $1", [animal]);
  if (synced.rows[0].claim_status !== "claimed" || synced.rows[0].owner_id !== owner) throw new Error("claim status not synced");
});

await check("members can't run the rules that made up trips, pages and notes", async () => {
  const owner = await user("lane3-closed@example.test");
  const animal = await horse(owner, "CLOSED HORSE", "tok-closed");
  await as("authenticated", owner);
  for (const fn of ["lane3_coggins_cascade", "lane3_brand_cascade"]) {
    if (!/permission denied/.test((await refused(`select horsegpt.${fn}($1)`, [animal])) ?? "")) throw new Error(`${fn} still runs`);
  }
});

await check("only a stallion takes bookings, and gelding him turns them off", async () => {
  const owner = await user("lane3-stud@example.test");
  const mare = await horse(owner, "MARE HORSE", "tok-mare");
  const stud = await horse(owner, "STUD HORSE", "tok-stud");
  await db.query("update horsegpt.animals set sex = case id when $1 then 'mare' else 'stallion' end where id in ($1, $2)", [mare, stud]);
  await as("authenticated", owner);
  const add = "insert into horsegpt.stallion_details (animal_id, accepting_bookings) values ($1, true)";
  if (!/HG_NOT_STALLION/.test((await refused(add, [mare])) ?? "")) throw new Error("a mare can take bookings");
  await db.query(add, [stud]);
  await db.query("update horsegpt.animals set sex = 'gelding' where id = $1", [stud]);
  const { rows } = await db.query("select accepting_bookings from horsegpt.stallion_details where animal_id = $1", [stud]);
  if (rows[0].accepting_bookings) throw new Error("a gelding still takes bookings");
});

await db.end();
if (failures.length) {
  console.log(`${passed} passed, ${failures.length} failed`);
  process.exit(1);
}
console.log(`${passed} passed`);
