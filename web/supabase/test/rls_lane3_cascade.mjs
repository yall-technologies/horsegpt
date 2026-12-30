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

const COGGINS = ["vetvault", "stablebook", "showday", "showoffice", "haulroute", "barnboss", "stallionrow", "tradingpost", "daysheet", "ranchsky"];
const REG = ["stablebook", "papertrail", "stallionrow", "herdbook", "brandbook"];
const BRAND = ["haulroute", "tradingpost"];

async function assertHandoffs(animal, kind, targets) {
  for (const app of targets) {
    const edge = await db.query(
      `select 1 from core.graph_edges
        where from_uuid = $1 and relation_type = 'handed_off' and is_active
          and metadata->>'target_app' = $2 and metadata->>'cascade_kind' = $3`,
      [animal, app, kind],
    );
    if (!edge.rowCount) throw new Error(`${kind} missing graph handoff for ${app}`);
    const box = await db.query(
      `select 1 from core.outbox_events
        where aggregate_uuid = $1 and target_app = $2 and event_type = $3`,
      [animal, app, `lane3.${kind}`],
    );
    if (!box.rowCount) throw new Error(`${kind} missing outbox handoff for ${app}`);
  }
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
  // Staff keep this one.
  const owner = await user("lane3-token-owner@example.test");
  await db.query("insert into horsegpt.admins (user_id) values ($1)", [owner]);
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

await check("owner can hydrate with the claim token and cascades stay idempotent", async () => {
  const owner = await user("lane3-cascade@example.test");
  const animal = await horse(owner, "CASCADE HORSE", "tok-cascade");
  const second = await horse(owner, "SECOND HORSE", "tok-second");
  await as("authenticated", owner);
  await db.query("select horsegpt.lane3_hydrate_on_claim($1, $2, $3)", [owner, animal, "tok-cascade"]);
  await db.query("select horsegpt.lane3_coggins_cascade($1)", [animal]);
  await db.query("select horsegpt.lane3_registration_cascade($1)", [animal]);
  await db.query("select horsegpt.lane3_brand_cascade($1)", [animal]);
  await db.query("select horsegpt.lane3_coggins_cascade($1)", [second]);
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
  const again = await db.query(
    `select
       (select count(*)::int from horsegpt.lane3_cascade_events where animal_id = $1) as events,
       (select count(*)::int from horsegpt.vetvault_records where animal_id = $1 and title = 'Coggins cascade') as coggins,
       (select count(*)::int from horsegpt.stablebook_profiles where animal_id = $1) as profiles,
       (select count(*)::int from horsegpt.lane3_cascade_log where animal_id = $1) as logs`,
    [animal],
  );
  if (first.rows[0].events < 10) throw new Error("coggins cascade skipped a downstream app");
  if (first.rows[0].coggins !== 0 || first.rows[0].profiles < 1) throw new Error("cascade skipped a downstream row or filed a made-up Coggins");
  if (JSON.stringify(first.rows[0]) !== JSON.stringify(again.rows[0])) throw new Error("second cascade duplicated rows");
  await db.query("reset role");
  const rows = await db.query(
    `select
       (select count(*)::int from horsegpt.daysheet_staff_reminders where animal_id = $1 and title = 'Coggins filed') as daysheet,
       (select count(*)::int from horsegpt.barnboss_outbox where client_key = 'coggins-' || $1::text) as barnboss,
       (select count(*)::int from horsegpt.haulroute_trips where title = 'Coggins haul hold ' || $1::text) as haul_one,
       (select count(*)::int from horsegpt.haulroute_trips where title = 'Coggins haul hold ' || $2::text) as haul_two,
       (select count(*)::int from horsegpt.ranchsky_notes where note = 'Coggins cascade reached RanchSky') as ranchsky,
       (select count(*)::int from horsegpt.stallionrow_public_pages where public_slug = 'coggins-' || $1::text) as stallion,
       (select count(*)::int from horsegpt.papertrail_upload_fields where animal_id = $1 and field_key = 'registered_name') as papers,
       (select count(*)::int from horsegpt.herdbook_animals where animal_id = $1) as herd,
       (select count(*)::int from horsegpt.brandbook_marks where animal_id = $1) as marks,
       (select count(*)::int from horsegpt.haulroute_roster where animal_id = $1) as roster`,
    [animal, second],
  );
  const got = rows.rows[0];
  if (got.daysheet < 1 || got.barnboss < 1 || got.ranchsky < 1 || got.stallion < 1) throw new Error("coggins downstream row missing");
  if (got.haul_one !== 1 || got.haul_two !== 1) throw new Error("coggins haul trip was not tied to each horse");
  if (got.papers < 1 || got.herd < 1 || got.marks < 1 || got.roster < 1) throw new Error("registration or brand row missing");
  await assertHandoffs(animal, "coggins", COGGINS);
  await assertHandoffs(animal, "registration", REG);
  await assertHandoffs(animal, "brand", BRAND);
  const synced = await db.query("select claim_status, owner_id from horsegpt.animals where id = $1", [animal]);
  if (synced.rows[0].claim_status !== "claimed" || synced.rows[0].owner_id !== owner) throw new Error("claim status not synced");
});

await db.end();
if (failures.length) {
  console.log(`${passed} passed, ${failures.length} failed`);
  process.exit(1);
}
console.log(`${passed} passed`);
