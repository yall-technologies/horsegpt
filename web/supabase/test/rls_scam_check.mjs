// The scam check: ads go to staff, chats warn only the person who gets the message, copied names are flagged, and a hidden ad stays down.
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { ad, assert, member, one, rows } from "./harness/wave4-helpers.mjs";

const found = async (id) => { await asOwner(); return rows(`select reason, note, status, reporter from horsegpt.reports where target_id = $1 and found_by_check order by created_at`, [id]); };
const admin = async () => { const id = await member(); await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; };
const change = async (who, id, set) => { await as("authenticated", who); await db.query(`update horsegpt.listings set ${set} where id = $1`, [id]); };
const LONG = "Ten year old sorrel mare, runs and turns, been to the pay window all season, hauls easy and stands tied all day.";

await check("an ad with a warning sign goes to staff once; a careful ad and a draft don't", async () => {
  const s = await member();
  const id = await ad(s, { title: "Mare, pay with gift cards" });
  let r = await found(id);
  assert(r.length === 1 && r[0].reason === "spam" && r[0].reporter === null && /gift cards/.test(r[0].note), "flagged");
  await change(s, id, "price_cents = 100, title = title");
  assert((await found(id)).length === 1, "not twice");
  await change(s, id, "description = 'or bitcoin'");
  r = await found(id);
  assert(r.length === 1 && /bitcoin/.test(r[0].note), "the open one is brought up to date");
  assert((await found(await ad(s, { title: "Mare. No wire transfers" }))).length === 0, "a careful seller");
  assert((await found(await ad(s, { title: "Bitcoin mare", status: "draft" }))).length === 0, "a draft");
});

await check("a sign counts unless it is itself turned down, and a horse named Crypto is no sign", async () => {
  await asOwner();
  const why = async (text) => (await one(`select horsegpt.scam_reasons($1) w`, [text])).w;
  for (const text of ["I do not have paypal so pay by gift card", "Not a problem just send a gift card", "No, send a gift card", "Why not pay with a gift card", "I can't do zelle, gift card only",
    "No wire transfer, send a gift card", "I never got it so wire the money", "He is paid in crypto", "We accept crypto", "Cryptocurrency is fine",
    "I can't ship without a wire transfer", "No holds without a gift card"]) assert((await why(text)).length > 0, `missed: ${text}`);
  for (const text of ["No wire transfers", "We don't take gift cards", "I will never ask for a verification code", "No wire transfers, gift cards or bitcoin", "We do not accept payment in crypto", "Can't take a cashier's check",
    "Crypto, 2015 sorrel gelding, $5,000", "I'm interested in Crypto", "I'll take Crypto on Friday", "By Crypto, out of a Dash mare", "He is a cryptorchid"]) assert((await why(text)).length === 0, `wrongly flagged: ${text}`);
});

await check("the same words as another seller's live ad are flagged on the later ad only", async () => {
  const [a, b] = [await member(), await member()];
  const first = await ad(a), later = await ad(b);
  await change(a, first, `description = '${LONG}'`);
  await change(b, later, `description = '  ${LONG.toUpperCase()}'`);
  assert((await found(first)).length === 0 && /another member/.test((await found(later))[0]?.note), "the copy");
});

await check("members report an ad; staff take it down and the seller can't put it back; leaving it up isn't asked again", async () => {
  const [s, m, boss] = [await member(), await member(), await admin()];
  const id = await ad(s);
  await as("authenticated", s);
  await mustFail(`select horsegpt.report_ad('${id}', 'fake', null)`);
  await as("authenticated", m);
  await db.query(`select horsegpt.report_ad($1, 'fake', 'not their horse')`, [id]);
  await as("authenticated", boss);
  const q = await one(`select * from horsegpt.admin_reports('open') where target_id = $1`, [id]);
  assert(q.target_label === "Ad: Sorrel mare" && q.target_href === `/market/${id}` && !q.target_hidden && q.reporter_name === "Test Rider", "staff see it");
  await db.query(`select horsegpt.admin_resolve_report($1, 'hide', 'not the owner')`, [q.id]);
  await asOwner();
  const l = await one(`select status, hidden_at from horsegpt.listings where id = $1`, [id]);
  assert(l.status === "withdrawn" && l.hidden_at, "down");
  await as("authenticated", s);
  await mustFail(`update horsegpt.listings set status = 'active' where id = '${id}'`);
  await mustFail(`update horsegpt.listings set hidden_at = null where id = '${id}'`);
  const mine = await one(`select * from horsegpt.my_hidden_items() where target_id = $1`, [id]);
  assert(mine.target_kind === "listing" && mine.status === "hidden", "the seller is told");
  assert((await one(`select horsegpt.second_look_ask('listing', $1, 'I own this mare') sent`, [id])).sent, "asked once");
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_second_look_decide($1, 'restore', 'papers match')`, [mine.id]);
  await as("authenticated", s);
  await db.query(`update horsegpt.listings set status = 'active' where id = $1`, [id]);
  assert((await one(`select status from horsegpt.listings where id = $1`, [id])).status === "active", "the seller can put it up again");
  const fine = await ad(s, { title: "Accepts crypto" });
  await as("authenticated", boss);
  const auto = await one(`select * from horsegpt.admin_reports('open') where target_id = $1`, [fine]);
  assert(auto.reporter_name === "Automatic check", "says who found it");
  await db.query(`select horsegpt.admin_resolve_report($1, 'no_action', 'a real seller')`, [auto.id]);
  assert((await one(`select target_label l from horsegpt.admin_report_log(5) where target_kind = 'listing' limit 1`)).l.startsWith("Ad: "), "log names the ad");
  await change(s, fine, "title = title || ' '");
  assert((await found(fine)).filter((r) => r.status === "open").length === 0, "staff's answer stands");
});

await check("in a chat only the one who gets the message is warned, and staff see nothing", async () => {
  const [a, b, c, boss] = [await member(), await member(), await member(), await admin()];
  await as("authenticated", a);
  const t = (await one(`select horsegpt.dm_open($1) t`, [b])).t;
  const bad = (await one(`select horsegpt.dm_send($1, 'I mail a cashier''s check, see bit.ly/x', '[]', null) m`, [t])).m;
  await db.query(`select horsegpt.dm_send($1, 'She hauls great', '[]', null)`, [t]);
  const see = async (who) => { await as("authenticated", who); return rows(`select * from horsegpt.chat_warnings($1)`, [t]); };
  const mine = await see(b);
  assert(mine.length === 1 && mine[0].message_id === bad && mine[0].why.length === 2, "warned with both reasons");
  assert((await see(a)).length === 0 && (await see(c)).length === 0 && (await see(boss)).length === 0, "nobody else");
  await as("anon", null);
  await mustFail(`select * from horsegpt.chat_warnings('${t}')`);
});

await check("a page and a person using a verified page's name are pointed out, the owner isn't", async () => {
  const [own, copy, friend] = [await member(), await member(), await member()];
  const page = async (who, name, slug) => { await as("authenticated", who); return (await one(`insert into horsegpt.profiles (kind, slug, name) values ('farm', $1, $2) returning id`, [slug, name])).id; };
  const real = await page(own, "Test Rider", `real-${own.slice(0, 8)}`);
  await asOwner();
  await db.query(`select set_config('horsegpt.allow_page_admin', 'on', false)`);
  await db.query(`update horsegpt.profiles set verified_at = now(), claim_status = 'verified' where id = $1`, [real]);
  await db.query(`select set_config('horsegpt.allow_page_admin', 'off', false)`);
  const fake = await page(copy, "TEST R1DER.", `fake-${copy.slice(0, 8)}`), second = await page(own, "Test Rider", `second-${own.slice(0, 8)}`);
  const r = await found(fake);
  assert(r.length === 1 && r[0].reason === "fake" && (await found(second)).length === 0 && (await found(real)).length === 0, "only the copy");
  await as("authenticated", copy);
  const t = (await one(`select horsegpt.dm_open($1) t`, [friend])).t;
  await db.query(`select horsegpt.dm_send($1, 'hello', '[]', null)`, [t]);
  await as("authenticated", friend);
  const w = await rows(`select * from horsegpt.chat_warnings($1)`, [t]);
  assert(w.length === 1 && w[0].message_id === null && /verified page/.test(w[0].why[0]), "the friend is told");
});

await check("only staff read or change the signs, each change is logged, and it counts at once", async () => {
  const [m, boss] = [await member(), await admin()];
  await as("authenticated", m);
  assert((await rows(`select 1 from horsegpt.scam_signs`)).length === 0, "members can't read the list");
  await mustFail(`select horsegpt.admin_scam_sign_save('words', 'horse for free', 'Too good to be true.', 'test reason')`);
  await as("authenticated", boss);
  await mustFail(`select horsegpt.admin_scam_sign_save('link', 'not an address', 'Too good to be true.', 'test reason')`);
  const id = (await one(`select horsegpt.admin_scam_sign_save('words', ' Pay My Cousin ', 'Wants someone else paid.', 'test reason') i`)).i;
  assert((await found(await ad(m, { title: "Mare, pay my cousin" }))).length === 1, "on");
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_scam_sign_set($1, false, 'test reason')`, [id]);
  assert((await found(await ad(m, { title: "Colt, pay my cousin" }))).length === 0, "off");
  assert((await rows(`select 1 from horsegpt.audit_log where action like 'scam_sign.%'`)).length >= 2, "logged");
});

await check("the three numbers of the check are Admin settings and count at once", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  const set = async (key, value) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = to_jsonb($2::int) where key = $1`, [key, value]); };
  const words = `Quiet ranch gelding, ${a.slice(0, 8)}`;
  const worded = async (who) => { const id = await ad(who); await change(who, id, `description = '${words}'`); return id; };
  await worded(a);
  assert((await found(await worded(b))).length === 0, "a short copied ad is left alone at 80");
  await set("scam_copied_ad_letters", 20);
  assert((await found(await worded(c))).length === 1, "and found at 20");
  await set("scam_copied_ad_letters", 80);
  await as("authenticated", a);
  const t = (await one(`select horsegpt.dm_open($1) t`, [b])).t;
  for (const text of ["Pay in bitcoin", "See you Friday"]) await db.query(`select horsegpt.dm_send($1, $2, '[]', null)`, [t, text]);
  await asOwner();
  await db.query(`update horsegpt_lockbox.dm_messages set created_at = now() - interval '1 hour' where thread_id = $1 and body = 'Pay in bitcoin'`, [t]);
  const warned = async () => { await as("authenticated", b); return (await rows(`select 1 from horsegpt.chat_warnings($1)`, [t])).length; };
  assert((await warned()) === 1, "an older message is read at 50");
  await set("scam_chat_messages", 1);
  assert((await warned()) === 0, "and only the newest at 1");
  await set("scam_chat_messages", 50);
});

await finish();
