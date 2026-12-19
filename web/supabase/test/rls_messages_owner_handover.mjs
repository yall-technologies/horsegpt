// Messages M13b / W27 (20261219149000_horsegpt_messages_owner_handover.sql): the chat owner hands ownership to
// another person in the chat; the old owner stays a chat admin; nobody else can; the hand-over is logged.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_owner_handover.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember } from "./harness/profiles_social-helpers.mjs";
import { makeGroup, joinActive } from "./harness/wave5_groups-helpers.mjs";

const member = async (extra) => { await asOwner(); return newMember(extra); };
const linkOf = async (u) => { await asOwner(); return (await one(`select link_id from horsegpt_lockbox.links where user_id = $1`, [u])).link_id; };
const roleOf = async (t, u) => { const l = await linkOf(u); return (await one(`select role from horsegpt_lockbox.dm_members where thread_id = $1 and link_id = $2`, [t, l])).role; };
async function club() {
  const [owner, a, b, outsider] = [await member(), await member(), await member(), await member()];
  const g = await makeGroup(owner, "Hand Club", "open", "members");
  for (const who of [a, b]) await joinActive(g.id, who);
  let t = null;
  for (const who of [owner, a]) { await as("authenticated", who); t = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t; }
  return { owner, a, b, outsider, t };
}

await check("owner hands the chat to a member: roles swap, old owner stays admin, it is logged", async () => {
  const { owner, a, t } = await club();
  const al = await linkOf(a);
  await as("authenticated", owner);
  await db.query(`select horsegpt.dm_owner_handover($1, $2)`, [t, al]);
  assert(await roleOf(t, a) === "owner", "new owner not owner");
  assert(await roleOf(t, owner) === "admin", "old owner not admin");
  await asOwner();
  const log = await one(`select count(*)::int n from horsegpt.audit_log where action = 'messages.owner_handover' and target_id = $1`, [String(t)]);
  assert(log.n === 1, `audit rows ${log.n}`);
});

await check("only the owner can hand over, and only to someone who opened the chat", async () => {
  const { owner, a, b, outsider, t } = await club();
  const [ol, bl, xl] = [await linkOf(owner), await linkOf(b), await linkOf(outsider)];
  await as("authenticated", a);
  await mustFail(`select horsegpt.dm_owner_handover($1, $2)`, [t, ol], /HG_NOT_ALLOWED/);
  await as("authenticated", outsider);
  await mustFail(`select horsegpt.dm_owner_handover($1, $2)`, [t, xl], /Thread not found/);
  await as("authenticated", owner);
  await mustFail(`select horsegpt.dm_owner_handover($1, $2)`, [t, bl], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.dm_owner_handover($1, $2)`, [t, ol], /HG_PICK_SOMEONE/);
  await as("anon", null);
  await mustFail(`select horsegpt.dm_owner_handover($1, $2)`, [t, ol], /permission denied/);
});

await finish();
