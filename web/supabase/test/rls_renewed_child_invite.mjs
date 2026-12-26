// A parent's invite for a child's own account keeps the child's rider page, also when it ran out and was made again.
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { randomUUID } from "node:crypto";
import { assert, member, one } from "./harness/wave4-helpers.mjs";

const child = async (parent, years) => {
  await as("authenticated", parent);
  await db.query(`select horsegpt.guardian_add_child('Sam', 'Rider', (current_date - make_interval(years => $1))::date, 'child-account-2026-12', false)`, [years]);
  return one(`select child_id, profile_id from horsegpt.my_children()`);
};
const joins = async (code, email) => {
  await asOwner();
  const id = randomUUID();
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Sam", last_name: "Rider", residence_state: "UT", birth_date: new Date(Date.now() - 14.5 * 365.25 * 864e5).toISOString().slice(0, 10) }]);
  return id;
};

await check("a renewed invite still hands the rider page to the child", async () => {
  const [parent, email] = [await member(), `${randomUUID()}@example.test`];
  const kid = await child(parent, 14);
  const first = await one(`select * from horsegpt.guardian_release_child($1, $2)`, [kid.child_id, email]);
  await asOwner();
  await db.query(`update horsegpt.invite_links set expires_at = now() - interval '1 day' where id = $1`, [first.id]);
  await as("authenticated", parent);
  const again = await one(`select * from horsegpt.invite_resend($1)`, [first.id]);
  const uid = await joins(again.code, email);
  assert((await one(`select owner_id from horsegpt.profiles where id = $1`, [kid.profile_id])).owner_id === uid, "the page moved with them");
  assert((await one(`select moved_to_user from horsegpt_lockbox.child_riders where id = $1`, [kid.child_id])).moved_to_user === uid, "marked as moved");
});

await check("an invite with a newer one in its place can't be renewed again, and says so in the list", async () => {
  const [parent, email] = [await member(), `${randomUUID()}@example.test`];
  const kid = await child(parent, 14);
  const first = await one(`select * from horsegpt.guardian_release_child($1, $2)`, [kid.child_id, email]);
  await asOwner();
  await db.query(`update horsegpt.invite_links set expires_at = now() - interval '1 day' where id = $1`, [first.id]);
  await as("authenticated", parent);
  const again = await one(`select * from horsegpt.invite_resend($1)`, [first.id]);
  await mustFail(`select * from horsegpt.invite_resend($1)`, [first.id], /HG_INVITE_REPLACED/);
  const newer = (await db.query(`select * from horsegpt.my_replaced_invites()`)).rows.map((r) => r.my_replaced_invites);
  assert(newer.length === 1 && newer[0] === first.id && again.id !== first.id, JSON.stringify(newer));
  await as("authenticated", await member());
  assert((await db.query(`select * from horsegpt.my_replaced_invites()`)).rows.length === 0, "someone else saw it");
});

await check("sending the child's invite to another email turns the first one off for good", async () => {
  const [parent, email] = [await member(), `${randomUUID()}@example.test`];
  const kid = await child(parent, 14);
  const first = await one(`select * from horsegpt.guardian_release_child($1, $2)`, [kid.child_id, `${randomUUID()}@example.test`]);
  const second = await one(`select * from horsegpt.guardian_release_child($1, $2)`, [kid.child_id, email]);
  await mustFail(`select * from horsegpt.invite_resend($1)`, [first.id], /HG_INVITE_REPLACED/);
  await asOwner();
  assert((await one(`select horsegpt.invite_status($1) s`, [first.code])).s === "revoked", "the first link still opens");
  const uid = await joins(second.code, email);
  assert((await one(`select owner_id from horsegpt.profiles where id = $1`, [kid.profile_id])).owner_id === uid, "the page moved with them");
});

await check("renewing anyone else's invite touches no child", async () => {
  const [parent, email] = [await member(), `${randomUUID()}@example.test`];
  const kid = await child(parent, 14);
  const release = await one(`select * from horsegpt.guardian_release_child($1, $2)`, [kid.child_id, email]);
  const friend = await one(`select * from horsegpt.create_invite($1, 'friend', 'email')`, [`${randomUUID()}@example.test`]);
  await asOwner();
  await db.query(`update horsegpt.invite_links set expires_at = now() - interval '1 day' where id = $1`, [friend.id]);
  await as("authenticated", parent);
  await db.query(`select * from horsegpt.invite_resend($1)`, [friend.id]);
  await asOwner();
  assert((await one(`select release_invite_id r from horsegpt_lockbox.child_riders where id = $1`, [kid.child_id])).r === release.id, "unchanged");
});

await finish();
