// The status page: anyone reads it, only admins post, it never says who, and fixed problems leave after the set days.
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, member, one } from "./harness/wave4-helpers.mjs";

const admin = async () => { const id = await member(); await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; };
const post = async (who, notice, title, state, body, parts = ["AI chat"]) => {
  await as("authenticated", who);
  return (await one(`select horsegpt.admin_status_post($1, $2, $3, $4, $5) id`, [notice, title, parts, state, body])).id;
};
const board = async () => { await as("anon", null); return (await one(`select horsegpt.status_board() b`)).b; };
const find = (b, id) => b.notices.find((n) => n.id === id);

await check("staff post a problem, update it and close it; a visitor sees each step and no names", async () => {
  const boss = await admin();
  const id = await post(boss, null, "Chat answers are slow", "looking", "Answers take over a minute. We are on it.");
  let n = find(await board(), id);
  assert(n.fixed_at === null && n.updates.length === 1 && n.parts[0] === "AI chat", JSON.stringify(n));
  await post(boss, id, null, "fixed", "Answers are back to normal speed.");
  const b = await board();
  n = find(b, id);
  assert(n.fixed_at && n.updates[0].state === "fixed" && n.updates[1].state === "looking", "newest first");
  assert(!JSON.stringify(b).includes(boss), "no names");
  await post(boss, id, null, "looking", "It came back, so we opened this again.");
  assert(find(await board(), id).fixed_at === null, "open again");
  await asOwner();
  const log = await one(`select count(*)::int n from horsegpt.audit_log where target_id = $1`, [id]);
  assert(log.n === 3, "each post is in the audit log");
});

await check("a fixed problem leaves after the set days, an open one never does", async () => {
  const boss = await admin();
  const [old, open] = [await post(boss, null, "Old problem, now fixed", "fixed", "This was fixed long ago."), await post(boss, null, "Old problem, still open", "looking", "We are still working on this.")];
  await asOwner();
  await db.query(`update horsegpt.status_notices set started_at = now() - interval '91 days', fixed_at = case when fixed_at is null then null else now() - interval '91 days' end where id in ($1, $2)`, [old, open]);
  const b = await board();
  assert(!find(b, old) && find(b, open), "history");
});

await check("bad posts are refused", async () => {
  const boss = await admin();
  await as("authenticated", boss);
  const say = `select horsegpt.admin_status_post($1, $2, $3, $4, $5)`;
  await mustFail(say, [null, "Chat is down", ["Not a part"], "looking", "We are looking into this now."], /HG_BAD_VALUE/);
  await mustFail(say, [null, "Chat is down", ["AI chat"], "nonsense", "We are looking into this now."]);
  await mustFail(say, [null, "Chat is down", ["AI chat"], "looking", "x"], /HG_BAD_VALUE/);
  await mustFail(say, ["00000000-0000-4000-8000-000000000000", null, null, "fixed", "We fixed this one already."], /HG_NOT_FOUND/);
});

await check("members and visitors can't post or read the tables", async () => {
  const say = `select horsegpt.admin_status_post(null, 'Chat is down', '{AI chat}', 'looking', 'We are looking into this.')`;
  await as("authenticated", await member());
  await mustFail(say); await mustFail(`select * from horsegpt.status_notices`); await mustFail(`select * from horsegpt.status_updates`);
  await as("anon", null);
  await mustFail(say); await mustFail(`select * from horsegpt.status_notices`);
});

await finish();
