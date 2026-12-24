// Rules of 20261224207000: claims go through their own door with the real inviter, and a repeat key answers only its owner.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_server_confirms.mjs
import { randomUUID } from "node:crypto";
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { member } from "./harness/profiles_social-helpers.mjs";

const one = async (sql, params) => (await db.query(sql, params)).rows[0];
const same = (got, want, what) => { if (got !== want) throw new Error(`${what}: ${got}, expected ${want}`); };
const PROMOTE = "select horsegpt.promote_ident_to_yalls_id($1, $2, $3, null, null, null, null, 'friend_invite', null) id";
const SEND = "select horsegpt.lane4_cash_transfer('send', 100, null, $1) id";

await check("a member can't call the inside steps of a claim", async () => {
  const uid = await member();
  await as("authenticated", uid);
  await mustFail(PROMOTE, [uid, randomUUID(), null], /permission denied/);
  await mustFail("select horsegpt.self_referral_blocked($1, 'a', null, null, null)", [uid], /permission denied/);
  await mustFail("select horsegpt.lane4_require_idempotency('k', 'cash.send', $1)", [uid], /permission denied/);
});

await check("a claim credits only the person who sent the invite", async () => {
  const [inviter, stranger] = [await member(), await member()];
  const uid = await member({}, inviter);
  await asOwner();
  await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: uid })]);
  await mustFail(PROMOTE, [uid, randomUUID(), stranger], /not who invited you/);
  const { id } = await one(PROMOTE, [uid, randomUUID(), inviter]);
  same((await one("select inviter_yalls_id i from horsegpt.profile_claim_binds where id = $1", [id])).i, inviter, "inviter");
});

await check("a claim link still works", async () => {
  const uid = await member();
  await asOwner();
  const { thing_uuid: target } = await one(`insert into ident.things (thing_uuid, entity_type, home_table, home_key, claim_status)
    values (gen_random_uuid(), 'person', 'sample', $1, 'unclaimed') returning thing_uuid`, [randomUUID()]);
  await db.query(`insert into horsegpt.smart_links (target_entity_uuid, intent, token_hash, expires_at)
    values ($1, 'friend_invite', encode(sha256(convert_to('sample-token', 'UTF8')), 'hex'), now() + interval '1 day')`, [target]);
  await as("authenticated", uid);
  const { id } = await one("select horsegpt.lane1_claim_bridge($1, null, 'friend_invite', null, 'sample-token') id", [target]);
  if (!id) throw new Error("no claim came back");
});

await check("a repeat key gives back only your own transfer", async () => {
  const [a, b] = [await member(), await member()];
  const key = randomUUID();
  await as("authenticated", a);
  const first = (await one(SEND, [key])).id;
  same((await one(SEND, [key])).id, first, "the same request again");
  await as("authenticated", b);
  await mustFail(SEND, [key], /HG_KEY_USED/);
});
await finish();
