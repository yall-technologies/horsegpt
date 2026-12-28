// The support desk, suggestions, help articles, staff, notes and looking at an account.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_staff_support.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, asService, expect, makeMinor, member, one, rows, WHY } from "./harness/staff-helpers.mjs";

const ticket = async (m, topic, body, child = false) => {
  await as("authenticated", m); await db.query(`select * from horsegpt.support_ticket_create($1, 'Need help', $2, p_about_child => $3)`, [topic, body, child]);
  await asOwner(); return (await one(`select id from horsegpt.support_tickets where user_id = $1 order by ticket_no desc limit 1`, [m])).id;
};
const desk = async (id) => (await rows(`select * from horsegpt.admin_desk()`)).find((t) => t.id === id);

await check("a new ticket is sorted: a child's is urgent, a staff rule gives it a label and a person", async () => {
  const m = await member(), h = await admin(), kid = await ticket(m, "other", "about my daughter", true);
  await as("authenticated", h);
  await db.query(`select horsegpt.admin_sort_rule_save(null, $1, $2)`, [{ name: "Wallet words", topics: [], words: ["wallet"], about_child: null, set_urgency: "high", assign_to: h, add_label: "cash", sort: 5, active: true }, WHY]);
  const cash = await ticket(m, "other", "My Wallet is stuck"); await as("authenticated", h);
  const a = await desk(kid), b = await desk(cash);
  expect(a.urgency === "urgent" && a.labels.includes("child"), JSON.stringify(a)); expect(b.urgency === "high" && b.assigned_to === h && b.labels.includes("cash"), JSON.stringify(b));
  expect((await rows(`select * from horsegpt.admin_desk(p_who => 'me')`)).length === 1 && (await rows(`select * from horsegpt.admin_desk(p_search => 'stuck')`)).length === 1, "filters");
});
await check("staff can only give a ticket to staff, and the change is logged", async () => {
  const m = await member(), h = await admin(), t = await ticket(m, "other", "hello there"); await as("authenticated", h);
  await mustFail(`select horsegpt.admin_desk_set($1, $2, 'high', '{}')`, [t, m], /HG_BAD_VALUE/);
  await db.query(`select horsegpt.admin_desk_set($1, $2, 'high', '{Billing}')`, [t, h]); const d = await desk(t);
  expect(d.assigned_to === h && d.labels[0] === "billing", JSON.stringify(d));
  await asOwner(); expect(await one(`select 1 x from horsegpt.audit_log where action = 'ticket.sort' and target_id = $1`, [t]), "not logged");
});
await check("a member rates their own closed ticket only, and staff see the numbers", async () => {
  const m = await member(), x = await member(), h = await admin(), t = await ticket(m, "other", "all good now"); const rate = `select horsegpt.support_rate($1, 'good', null)`;
  await as("authenticated", m); await mustFail(rate, [t], /HG_NOT_OPEN/);
  await as("authenticated", h); await db.query(`select horsegpt.admin_set_ticket_status($1, 'closed')`, [t]);
  await as("authenticated", x); await mustFail(rate, [t], /HG_NOT_OPEN/); await as("authenticated", m); await db.query(rate, [t]);
  expect((await one(`select * from horsegpt.support_my_rating($1)`, [t])).rating === "good", "not kept");
  await as("authenticated", h); const n = (await one(`select horsegpt.admin_desk_numbers(30) n`)).n; expect(n.good === 1 && n.closed === 1 && n.new === 1, JSON.stringify(n));
});
await check("a ready-made reply is written, changed and taken away", async () => {
  await as("authenticated", await admin()); const save = `select horsegpt.admin_reply_save($1, $2, $3, $4) id`;
  const { id } = await one(save, [null, "Thanks", "Thank you for telling us.", WHY]); await db.query(save, [id, "Thanks", "Thank you so much.", WHY]); await db.query(save, [id, "Thanks", "", WHY]);
  await asOwner(); expect(!(await one(`select 1 from horsegpt.support_replies where id = $1`, [id])), "still there");
});
await check("a quiet ticket closes after its days, and 0 days never closes one", async () => {
  const m = await member(), t = await ticket(m, "other", "waiting on me"); const old = () => db.query(`update horsegpt.support_tickets set status = 'waiting', updated_at = now() - interval '60 days' where id = $1`, [t]);
  await db.query(`set local session_replication_role = replica`); await old(); await db.query(`set local session_replication_role = origin`);
  await db.query(`update horsegpt.system_settings set value = '0' where key = 'support_quiet_close_days'`);
  await asService(); expect((await one(`select horsegpt.svc_support_quiet_close() n`)).n === 0, "closed with 0");
  await asOwner(); await db.query(`update horsegpt.system_settings set value = '14' where key = 'support_quiet_close_days'`);
  await asService(); expect((await one(`select horsegpt.svc_support_quiet_close() n`)).n === 1, "didn't close");
});
await check("a member is told when a quiet ticket closes, and one about safety or a child stays open", async () => {
  const m = await member(), plain = await ticket(m, "other", "waiting on me"), safety = await ticket(m, "safety", "somebody scared me"), kid = await ticket(m, "other", "about my son", true), marked = await ticket(m, "other", "one staff marked");
  await as("authenticated", await admin()); await db.query(`select horsegpt.admin_desk_set($1, null, 'urgent', '{safety}')`, [marked]); await asOwner();
  await db.query(`set local session_replication_role = replica`); await db.query(`update horsegpt.support_tickets set status = 'waiting', updated_at = now() - interval '60 days' where user_id = $1`, [m]); await db.query(`set local session_replication_role = origin`);
  await asService(); expect((await one(`select horsegpt.svc_support_quiet_close() n`)).n === 1, "wrong number closed"); await asOwner();
  const open = (await rows(`select id from horsegpt.support_tickets where user_id = $1 and status = 'waiting'`, [m])).map((t) => t.id); expect([safety, kid, marked].every((t) => open.includes(t)), "a safety or child ticket closed");
  const told = await rows(`select link, ref_id from horsegpt.notifications where user_id = $1 and kind = 'ticket_closed'`, [m]); expect(told.length === 1 && told[0].ref_id === plain && told[0].link === `/support/${plain}`, JSON.stringify(told));
});
await check("suggestions: a vote a person across repeats, and one note to each when it is built", async () => {
  const [a, b, c] = [await member(), await member(), await member()], h = await admin(); const say = async (m, w) => { await as("authenticated", m); return (await one(`insert into horsegpt.area_suggestions (area, body) values ('tools', $1) returning id`, [w])).id; };
  const one1 = await say(a, "A darker night look"), two = await say(b, "Night colors please");
  for (const s of [one1, two]) { await as("authenticated", c); await db.query(`insert into horsegpt.area_suggestion_votes (suggestion_id, voter_id, value) values ($1, $2, 1)`, [s, c]); }
  const answer = `select horsegpt.admin_suggestion_answer($1, $2, $3, null, $4, $5) n`; await as("authenticated", h);
  await mustFail(answer, [one1, "not_now", "", null, WHY], /HG_BAD_VALUE/); await db.query(answer, [two, "heard", null, one1, WHY]);
  const board = await rows(`select * from horsegpt.suggestion_board()`); expect(board.length === 1 && Number(board[0].score) === 1 && Number(board[0].repeats) === 1, JSON.stringify(board));
  expect((await one(answer, [one1, "shipped", "It is under Settings.", null, WHY])).n === 3, "three people should hear"); expect((await one(answer, [one1, "shipped", "Same.", null, WHY])).n === 0, "told twice");
});
await check("the daily suggestion limit in Admin is followed", async () => {
  await asOwner(); await db.query(`update horsegpt.system_settings set value = '1' where key = 'suggestions_per_day'`); await as("authenticated", await member());
  const s = `insert into horsegpt.area_suggestions (area, body) values ('tools', 'More of this')`; await db.query(s); await mustFail(s, [], /HG_LIMIT/);
});
await check("a visitor reads published help only; staff write it", async () => {
  const save = `select horsegpt.admin_help_save(null, $1, $2)`, art = { slug: "test-draft", title: "A draft", body: "Not ready yet, but long enough.", area: "horses", published: false };
  await as("authenticated", await admin()); await db.query(save, [art, WHY]); await as("anon", null); const list = await rows(`select * from horsegpt.help_list()`);
  expect(list.length >= 17 && !list.some((x) => x.slug === "test-draft"), `${list.length}`);
});
await check("only the Owner adds, changes or removes staff, never themselves, and never a minor", async () => {
  const o = await admin("owner"), h = await admin(), m = await member(), kid = await member(); await asOwner();
  await makeMinor(kid); const no = async (id) => (await one(`select member_no n from horsegpt.accounts where user_id = $1`, [id])).n;
  const [mn, kn, on] = [await no(m), await no(kid), await no(o)], save = `select horsegpt.admin_staff_save($1, 'helper', 500, $2)`;
  await as("authenticated", h); await mustFail(save, [mn, WHY], /HG_OWNER_ONLY/); await mustFail(`select horsegpt.admin_staff_remove($1, $2)`, [o, WHY], /HG_OWNER_ONLY/);
  await as("authenticated", o); await mustFail(save, [kn, WHY], /HG_NOT_ALLOWED/); await mustFail(save, [on, WHY], /HG_NOT_ALLOWED/); await db.query(save, [mn, WHY]);
  await db.query(`select horsegpt.admin_staff_remove($1, $2)`, [m, WHY]); await asOwner(); expect(!(await one(`select 1 from horsegpt.admins where user_id = $1`, [m])), "still staff");
});
await check("a private note is seen by staff, and removed only by its writer or the Owner", async () => {
  const m = await member(), h = await admin(), x = await admin(); await as("authenticated", h); const { id } = await one(`select horsegpt.admin_note_add($1, 'Called about a refund') id`, [m]);
  await as("authenticated", x); expect((await rows(`select * from horsegpt.admin_notes($1)`, [m])).length === 1, "not seen"); await mustFail(`select horsegpt.admin_note_remove($1)`, [id], /HG_NOT_FOUND/);
  await as("authenticated", h); await db.query(`select horsegpt.admin_note_remove($1)`, [id]); expect((await rows(`select * from horsegpt.admin_notes($1)`, [m])).length === 0, "still there");
});
await check("a look at an account: only the one who started it, only while it lasts, never a minor's, no message text", async () => {
  await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = true where key = 'impersonation'`); const m = await member(), h = await admin(), x = await admin();
  await as("authenticated", h); await db.query(`select horsegpt.admin_impersonation_start($1, 'They said yes by email')`, [m]); const { id } = await one(`select id from horsegpt.admin_looks()`), look = `select horsegpt.admin_member_look($1) l`;
  const seen = (await one(look, [id])).l; expect(seen.member && Array.isArray(seen.horses) && !/@example|"body"|phone/.test(JSON.stringify(seen)), JSON.stringify(seen));
  await db.query(look, [id]); await asOwner(); expect((await rows(`select 1 from horsegpt.notifications where user_id = $1 and kind = 'account_look' and ref_id = $2`, [m, id])).length === 1, "the member should be told once a look");
  await as("authenticated", x); await mustFail(look, [id], /HG_NOT_FOUND/); await makeMinor(m);
  await as("authenticated", h); await mustFail(look, [id], /HG_MINOR/); await asOwner(); await db.query(`update horsegpt.impersonation_sessions set ended_at = now() where id = $1`, [id]);
  await as("authenticated", h); await mustFail(look, [id], /HG_ENDED/);
});
await finish();
