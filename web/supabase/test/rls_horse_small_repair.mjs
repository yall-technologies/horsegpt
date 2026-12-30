// Small repair to horse records. Adds one function and one trigger, replaces one function. Changes no saved row. Checks for migration 20261226169913.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_horse_small_repair.mjs
import { db, as, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { member, one, rows, asOwner, eq } from "./harness/barn_care-helpers.mjs";

const TOKEN = "sample-token-1";
const BY_HAND = /HG_CLAIM_FIELDS/;
const HOLD = `select horsegpt.lane3_hydrate_on_claim($1, $2, $3)`;
const SET = `update horsegpt.animals set claim_token = $2, claim_status = 'unclaimed' where id = $1`;

async function staff() {
  const m = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [m.id]);
  return m;
}
async function horse(keeper, visibility = "members") {
  await as("authenticated", keeper.id);
  return (await one(`insert into horsegpt.animals (name, visibility) values ('SAMPLE BRISK ARROW', $1) returning id`, [visibility])).id;
}
/** Sets up a row. */
async function tie(id, who, role, permission) {
  await asOwner();
  await db.query(`insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status) values ($1, $2, $3, $4, 'active')`, [id, who.id, role, permission]);
}
/** Sets up a row. */
async function marked(id, status = "unclaimed") {
  await asOwner();
  await db.query(`update horsegpt.animals set claim_token = $2, claim_status = $3 where id = $1`, [id, TOKEN, status]);
}
async function look(id) {
  await asOwner();
  return one(`select owner_id, claim_status, claim_token from horsegpt.animals where id = $1`, [id]);
}
async function sell(id, from, to) {
  await as("authenticated", from.id);
  const { t } = await one(`select o.transfer_id as t from horsegpt.animal_transfer_offer($1, $2, current_date, null) o`, [id, to.id]);
  await as("authenticated", to.id);
  await db.query(`select horsegpt.animal_transfer_respond($1, true, null)`, [t]);
  eq((await look(id)).owner_id, to.id, "the sale went through");
}

for (const [role, permission] of [["trainer", "edit"], ["trainer", "manage"], ["barn_manager", "manage"], ["staff", "edit"], ["co_owner", "edit"]])
  await check("horse record rule 1", async () => {
    const [owner, helper] = [await member(), await member()];
    const id = await horse(owner);
    await tie(id, helper, role, permission);
    await as("authenticated", helper.id);
    await mustFail(SET, [id, TOKEN], BY_HAND);
    await mustFail(`update horsegpt.animals set claim_token = $2 where id = $1`, [id, TOKEN], BY_HAND);
    await mustFail(`update horsegpt.animals set claim_status = 'unclaimed' where id = $1`, [id], BY_HAND);
    await mustFail(HOLD, [helper.id, id, TOKEN]);
    eq((await db.query(`update horsegpt.animals set color = 'bay', markings = 'star' where id = $1`, [id])).rowCount, 1, "an edit");
    eq((await look(id)).owner_id, owner.id, "the owner");
  });

await check("horse record rule 2", async () => {
  const owner = await member();
  const id = await horse(owner);
  await as("authenticated", owner.id);
  await mustFail(SET, [id, TOKEN], BY_HAND);
  await mustFail(`insert into horsegpt.animals (name, claim_status) values ('SAMPLE TWO', 'unclaimed')`, [], BY_HAND);
  await mustFail(`insert into horsegpt.animals (name, claim_token) values ('SAMPLE TWO', $1)`, [TOKEN], BY_HAND);
});

for (const status of ["unclaimed", "claimed"])
  await check("horse record rule 3", async () => {
    const [owner, other] = [await member(), await member()];
    const id = await horse(owner);
    await marked(id, status);
    await as("authenticated", other.id);
    await mustFail(HOLD, [other.id, id, TOKEN], /Only the owner/);
    eq((await look(id)).owner_id, owner.id, "the owner");
  });

for (const buyerIs of ["a member", "staff"])
  await check("horse record rule 4", async () => {
    const [seller, buyer] = [await member(), buyerIs === "staff" ? await staff() : await member()];
    const id = await horse(seller);
    await marked(id);
    await sell(id, seller, buyer);
    const now = await look(id);
    eq([now.claim_status, now.claim_token], ["claimed", null], "after the sale");
    await as("authenticated", seller.id);
    await mustFail(HOLD, [seller.id, id, TOKEN], /Only the owner/);
    eq((await look(id)).owner_id, buyer.id, "the owner");
  });

await check("horse record rule 5", async () => {
  const [keeper, claimer, late] = [await staff(), await member(), await member()];
  const id = await horse(keeper);
  await marked(id);
  await as("authenticated", claimer.id);
  await mustFail(HOLD, [claimer.id, id, "wrong"], /Only the owner/);
  await db.query(HOLD, [claimer.id, id, TOKEN]);
  const now = await look(id);
  eq([now.owner_id, now.claim_status, now.claim_token], [claimer.id, "claimed", null], "after");
  await as("authenticated", late.id);
  await mustFail(HOLD, [late.id, id, TOKEN], /Only the owner/);
});

await check("horse record rule 6", async () => {
  const owner = await member();
  const id = await horse(owner);
  await marked(id);
  await as("authenticated", owner.id);
  eq((await db.query(`update horsegpt.animals set barn_name = 'Dash' where id = $1`, [id])).rowCount, 1, "an edit");
  eq((await one(`select horsegpt.lane1_claim_horse($1, null, null) as a`, [id])).a, "claimed", "own horse");
  await db.query(HOLD, [owner.id, id, null]);
  const now = await look(id);
  eq([now.owner_id, now.claim_status], [owner.id, "claimed"], "after");
});

await check("horse record rule 7", async () => {
  const owner = await member();
  const id = await horse(owner);
  await as("authenticated", owner.id);
  await db.query(`update horsegpt.animals set name = 'SAMPLE NEW NAME', claim_status = 'claimed' where id = $1`, [id]);
  await db.query(`insert into horsegpt.animals (name, claim_status) values ('SAMPLE THREE', 'claimed')`);
  eq((await rows(`select 1 from horsegpt.animals where owner_id = $1`, [owner.id])).length, 2, "both horses");
  eq((await db.query(`delete from horsegpt.animals where id = $1`, [id])).rowCount, 1, "removed");
});

await check("horse record rule 8", async () => {
  const [keeper, next] = [await staff(), await staff()];
  const id = await horse(keeper);
  await db.query("reset role; set local role service_role");
  await db.query(SET, [id, TOKEN]);
  eq((await look(id)).claim_status, "unclaimed", "set by staff");
  await db.query(`select set_config('horsegpt.allow_transfer', 'on', true)`);
  await db.query(`update horsegpt.animals set owner_id = $2, claim_status = 'pending_verification', claim_token = 'sample-token-2' where id = $1`, [id, next.id]);
  const now = await look(id);
  eq([now.claim_status, now.claim_token], ["pending_verification", "sample-token-2"], "as saved");
  eq((await one(`select has_function_privilege('authenticated', 'horsegpt.horse_claim_kept()', 'execute') as y`)).y, false, "closed");
});

await finish();
