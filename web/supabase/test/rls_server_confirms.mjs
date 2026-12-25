// Rules of 20261223088100: the inside steps of a claim stay inside, and a repeat key answers only its owner.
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
