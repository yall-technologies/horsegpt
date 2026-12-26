// Second looks (20261226130000): a member is told when staff hide something, can ask once for another look, and staff can put it back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_second_look.mjs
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
  try { await fn(); passed++; console.log("ok   -", name); }
  catch (e) { failures.push(name); console.log("FAIL -", name, "\n      ", e.message); if (process.env.DEBUG) console.log(e.stack); }
  finally { await db.query("rollback"); }
}
async function as(role, uid) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}
async function asOwner() { await db.query("reset role"); await db.query(`select set_config('request.jwt.claims', '', true)`); }
async function mustFail(sql, params, pattern) {
  await db.query("savepoint s");
  try { await db.query(sql, params); } catch (e) {
    await db.query("rollback to savepoint s");
    if (pattern && !pattern.test(e.message)) throw new Error(`failed for the wrong reason: ${e.message}`);
    return;
  }
  throw new Error(`expected failure but it worked: ${sql}`);
}
const assert = (c, m) => { if (!c) throw new Error(m); };
const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
async function member(extra = {}) {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const code = (await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email])).code;
  const id = randomUUID();
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true, ...extra }]);
  return id;
}
const one = async (sql, p = []) => (await rows(sql, p))[0];
async function post(author, body) {
  await as("authenticated", author);
  return (await one(`insert into horsegpt.posts (body) values ($1) returning id`, [body])).id;
}
async function hide(admin, reporter, kind, id) {
  await as("authenticated", reporter);
  await db.query(`select horsegpt.report_item($1, $2, 'spam')`, [kind, id]);
  await as("authenticated", admin);
  const r = await one(`select id from horsegpt.admin_reports('open') where target_id = $1 limit 1`, [id]);
  await db.query(`select horsegpt.admin_resolve_report($1, 'hide', 'Looks like spam')`, [r.id]);
}
async function people() {
  const [owner, other, admin] = [await member(), await member(), await member()];
  await asOwner();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [admin]);
  return { owner, other, admin };
}
const mine = async (uid) => { await as("authenticated", uid); return rows(`select * from horsegpt.my_hidden_items()`); };
const told = async (uid, kind) => { await asOwner(); return rows(`select title, body from horsegpt.notifications where user_id = $1 and kind = $2`, [uid, kind]); };

await check("the owner is told once, with the reason, and never who reported it or what staff wrote", async () => {
  const { owner, other, admin } = await people(), third = await member();
  const id = await post(owner, "Selling hay");
  await as("authenticated", third); await db.query(`select horsegpt.report_item('post', $1, 'spam')`, [id]);
  await hide(admin, other, "post", id);
  const [item, ...more] = await mine(owner);
  assert(item.status === "hidden" && item.reason === "spam" && more.length === 0, JSON.stringify([item, more]));
  assert((await told(owner, "item_hidden")).length === 1, "told more or less than once");
  assert(!JSON.stringify([item, await told(owner, "item_hidden")]).includes("Looks like spam"), "the staff note got out");
  assert(!/report|someone/i.test(JSON.stringify(await told(owner, "item_hidden"))), "says that a member reported it");
  assert((await mine(other)).length === 0, "somebody else sees it");
});
await check("in a private chat the sender learns only that we hid it: no report, no reason", async () => {
  const { owner, other, admin } = await people();
  await as("authenticated", owner);
  const chat = (await one(`select horsegpt.dm_open($1) t`, [other])).t;
  const id = (await one(`select horsegpt.dm_send($1, 'Something rude', '[]', null) m`, [chat])).m;
  await hide(admin, other, "message", id);
  const [item] = await mine(owner);
  const notes = await told(owner, "item_hidden");
  assert(item.target_id === id && item.status === "hidden" && item.reason === null, JSON.stringify(item));
  assert(notes.length === 1 && notes[0].title === "We hid your message" && !/report|someone|member|spam/i.test(JSON.stringify(notes)), JSON.stringify(notes));
  await as("authenticated", owner);
  assert((await one(`select horsegpt.second_look_ask('message', $1, null) as sent`, [id])).sent === true, "can still ask");
  await as("authenticated", admin);
  assert((await one(`select reason from horsegpt.admin_second_looks() where id = $1`, [item.id])).reason === "spam", "staff still see why");
});
await check("a second look can be asked once, only by the owner, and staff are told with a due time", async () => {
  const { owner, other, admin } = await people();
  await hide(admin, other, "post", await post(owner, "Selling hay"));
  const [item] = await mine(owner);
  const ask = `select horsegpt.second_look_ask('post', $1, 'This is my own hay') as sent`;
  await as("authenticated", other); assert((await one(ask, [item.target_id])).sent === false, "somebody else asked");
  await as("authenticated", owner);
  assert((await one(ask, [item.target_id])).sent === true, "the ask was not saved");
  await mustFail(ask, [item.target_id], /HG_ASKED/);
  await mustFail(`select * from horsegpt.admin_second_looks()`, [], /Only an admin/);
  await mustFail(`select horsegpt.admin_second_look_decide($1, 'restore', 'me')`, [item.id], /Only an admin/);
  await mustFail(`select * from horsegpt.hidden_items`, [], /permission denied/);
  await as("authenticated", admin);
  const [q] = await rows(`select *, extract(epoch from due_at - asked_at) / 3600 as hours from horsegpt.admin_second_looks() where id = $1`, [item.id]);
  assert(Number(q.hours) === 48 && q.late === false && q.staff_note === "Looks like spam", JSON.stringify(q));
  assert((await told(admin, "second_look")).length === 1, "staff not told");
});
await check("with the switch off the ask goes to Support, and one already asked can still be decided", async () => {
  const { owner, other, admin } = await people();
  await hide(admin, other, "post", await post(owner, "Selling hay"));
  await hide(admin, other, "post", await post(owner, "Selling straw"));
  const [a, b] = await mine(owner);
  const ask = `select horsegpt.second_look_ask('post', $1, 'Mine') as sent`;
  await as("authenticated", owner); await one(ask, [a.target_id]);
  await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = false where key = 'second_look'`);
  await as("authenticated", owner);
  assert((await one(ask, [b.target_id])).sent === false, "the app sends a support ticket on false");
  await as("authenticated", admin); await db.query(`select horsegpt.admin_second_look_decide($1, 'restore', 'Fine')`, [a.id]);
  assert((await mine(owner)).find((r) => r.id === a.id).status === "restored", "still decided");
});
await check("putting it back shows it again, tells the owner and is logged; keeping it leaves it hidden", async () => {
  const { owner, other, admin } = await people();
  for (const [action, back] of [["restore", true], ["keep", false]]) {
    const id = await post(owner, `Selling ${action}`);
    await hide(admin, other, "post", id);
    const item = (await mine(owner)).find((x) => x.status === "hidden");
    await db.query(`select horsegpt.second_look_ask('post', $1, null)`, [item.target_id]);
    await as("authenticated", admin);
    await db.query(`select horsegpt.admin_second_look_decide($1, $2, 'Checked it again')`, [item.id, action]);
    await mustFail(`select horsegpt.admin_second_look_decide($1, 'restore', 'twice')`, [item.id], /HG_NOT_OPEN/);
    await as("authenticated", other);
    assert(((await rows(`select id from horsegpt.posts where id = $1`, [id])).length === 1) === back, `${action}: wrong for other members`);
    await asOwner();
    assert((await rows(`select 1 from horsegpt.audit_log where action = $1 and target_id = $2`, [`second_look.${action}`, item.id])).length === 1, "not logged");
  }
  assert((await told(owner, "second_look_done")).length === 2, "the owner was not told");
});
await check("putting a member back returns only what that decision hid", async () => {
  const { owner, other, admin } = await people();
  const [early, late] = [await post(owner, "Hidden before"), await post(owner, "Hidden with the member")];
  await hide(admin, other, "post", early);
  await asOwner();
  await db.query(`select set_config('horsegpt.allow_hide', 'on', true)`);
  await db.query(`update horsegpt.posts set hidden_at = now() - interval '2 days' where id = $1`, [early]);
  await db.query(`select set_config('horsegpt.allow_hide', 'off', true)`);
  await hide(admin, other, "member", owner);
  const item = (await mine(owner)).find((x) => x.target_kind === "member");
  await db.query(`select horsegpt.second_look_ask('member', $1, 'That was not me')`, [item.target_id]);
  await as("authenticated", admin);
  await db.query(`select horsegpt.admin_second_look_decide($1, 'restore', 'Wrong person')`, [item.id]);
  await asOwner();
  const left = await rows(`select id from horsegpt.posts where author = $1 and hidden_at is not null`, [owner]);
  assert(left.length === 1 && left[0].id === early, JSON.stringify(left));
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
if (failures.length) process.exit(1);
