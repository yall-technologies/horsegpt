// Who has to say yes when a horse's owners change: business pages holding a share, co-owners in a sale, nobody dropped unasked.
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { expect, horse, member, n, one, rows } from "./harness/screen_gaps-helpers.mjs";

const propose = (h, lines) => one(`select horsegpt.ownership_change_propose($1, $2) id`, [h, JSON.stringify(lines)]).then((r) => r.id);
const answer = (id, yes = true) => one(`select horsegpt.ownership_change_answer($1, $2) s`, [id, yes]).then((r) => r.s);
const respond = (id, yes = true) => one(`select horsegpt.animal_transfer_respond($1, $2) s`, [id, yes]).then((r) => r.s);
const page = async (owner) => { await asOwner(); return (await one(`insert into horsegpt.profiles (kind, slug, name, owner_id) values ('business', 'llc-' || gen_random_uuid(), 'Sample Horse LLC', $1) returning id`, [owner])).id; };
const owners = async (h) => { await asOwner(); return rows(`select coalesce(party_profile_id, party_user_id) who, role, share_pct::float s, end_date::text ended from horsegpt.animal_ties where animal_id = $1 and role in ('owner', 'co_owner') and status = 'active' order by share_pct desc`, [h]); };
async function shared(seller, co) {
  await asOwner(); const h = await horse(seller);
  await as("authenticated", seller); const c = await propose(h, [{ user_id: seller, share_pct: 60 }, { user_id: co, share_pct: 40 }]);
  await as("authenticated", co); await answer(c);
  await asOwner(); await db.query(`update horsegpt.ownership_changes set decided_at = now() - interval '8 days' where id = $1`, [c]);
  return h;
}

await check("a business page holds a share: its owner says yes for it, and the horse's owner can hold theirs through a business too", async () => {
  const o = await member(), b = await member(), x = await member(); const llc = await page(b), mine = await page(o); const h = await horse(o);
  await as("authenticated", o);
  const c = await propose(h, [{ profile_id: mine, share_pct: 60 }, { profile_id: llc, share_pct: 40 }]);
  await as("authenticated", x); await mustFail(`select horsegpt.ownership_change_answer($1, true)`, [c], /HG_NOT_PENDING/);
  await as("authenticated", b); expect(await answer(c) === "done", "the business owner's yes should finish it");
  const now = await owners(h);
  expect(now.length === 3 && now.find((t) => t.who === llc)?.s === 40 && now.find((t) => t.who === mine)?.s === 60, JSON.stringify(now));
});
await check("one person can't hold a share themselves and another through a business in one list", async () => {
  const o = await member(), b = await member(); const llc = await page(b), mine = await page(o); const h = await horse(o);
  await as("authenticated", o);
  for (const lines of [[{ user_id: o, share_pct: 50 }, { profile_id: mine, share_pct: 50 }], [{ user_id: o, share_pct: 20 }, { user_id: b, share_pct: 40 }, { profile_id: llc, share_pct: 40 }]])
    await mustFail(`select horsegpt.ownership_change_propose($1, $2)`, [h, JSON.stringify(lines)], /HG_ONE_HOLDING/);
});
await check("with the Admin switch off, one person holds several shares, answers once for all of them, and a dropped one is shown to them", async () => {
  const o = await member(), b = await member(); const llc = await page(b), mine = await page(o); const h = await horse(o);
  const flip = async (on) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $1::jsonb where key = 'owner_one_share_only'`, [JSON.stringify(on)]); };
  await flip(false);
  await as("authenticated", o);
  const c = await propose(h, [{ user_id: o, share_pct: 30 }, { profile_id: mine, share_pct: 20 }, { user_id: b, share_pct: 25 }, { profile_id: llc, share_pct: 25 }]);
  await as("authenticated", b);
  expect(await n(`select count(*) n from horsegpt.ownership_change_lines where change_id = $1`, [c]) === 2, "one line for each person who answers");
  expect(await answer(c) === "done", "one yes should cover both of their shares");
  const now = Object.fromEntries((await owners(h)).map((t) => [t.who, t.s]));
  expect(now[o] === 30 && now[mine] === 20 && now[b] === 25 && now[llc] === 25, JSON.stringify(now));
  await asOwner(); await db.query(`update horsegpt.ownership_changes set decided_at = now() - interval '8 days' where id = $1`, [c]);
  await as("authenticated", o); const d = await propose(h, [{ user_id: o, share_pct: 50 }, { profile_id: mine, share_pct: 25 }, { user_id: b, share_pct: 25 }]);
  await as("authenticated", b); const line = await one(`select share_pct::float s, other_shares from horsegpt.ownership_change_lines where change_id = $1 and party_user_id = $2`, [d, b]);
  expect(line.s === 25 && line.other_shares.length === 1 && line.other_shares[0].profile_id === llc && line.other_shares[0].share_pct === 0, JSON.stringify(line));
  expect(await answer(d) === "done", "done");
  const after = Object.fromEntries((await owners(h)).map((t) => [t.who, t.s]));
  expect(after[o] === 50 && after[mine] === 25 && after[b] === 25 && !(llc in after), JSON.stringify(after));
  await flip(true);
});
await check("the owner can hold all of it through their own business and keep the horse's page", async () => {
  const o = await member(); const llc = await page(o); const h = await horse(o);
  await as("authenticated", o); const c = await propose(h, [{ profile_id: llc, share_pct: 100 }]);
  expect(await answer(c).catch(() => "none") !== "waiting", "no one else to ask");
  const now = await owners(h);
  expect(now.find((t) => t.who === llc)?.s === 100 && now.find((t) => t.who === o)?.s === 0, JSON.stringify(now));
});
await check("a co-owner can't be dropped or removed without their yes", async () => {
  const o = await member(), b = await member(); const h = await shared(o, b);
  const tie = (await one(`select id from horsegpt.animal_ties where animal_id = $1 and role = 'co_owner'`, [h])).id;
  await as("authenticated", o); await mustFail(`select horsegpt.tie_end($1)`, [tie], /HG_NOT_ALLOWED/);
  const c = await propose(h, [{ user_id: o, share_pct: 100 }]);
  expect((await owners(h)).length === 2, "nothing may move before the yes");
  await as("authenticated", b); expect(await n(`select count(*) n from horsegpt.ownership_change_lines where change_id = $1 and share_pct = 0`, [c]) === 1, "the co-owner should be asked");
  expect(await answer(c) === "done", "done");
  expect((await owners(h)).length === 1, "the co-owner's share should have ended");
});
await check("a sale waits for the co-owner as well as the buyer, in any order, and leaves dated lines", async () => {
  const o = await member(), b = await member(), buyer = await member(), x = await member();
  for (const buyerFirst of [true, false]) {
    const h = await shared(o, b);
    await as("authenticated", o); const t = (await one(`select transfer_id id from horsegpt.animal_transfer_offer($1, $2, current_date)`, [h, buyer])).id;
    await as("authenticated", x); expect(await n(`select count(*) n from horsegpt.animal_transfers where id = $1`, [t]) === 0, "outsider sees the sale");
    expect((await rows(`select * from horsegpt.sale_answers($1)`, [t])).length === 0, "outsider sees who signs");
    await mustFail(`select horsegpt.animal_transfer_respond($1, true)`, [t], /HG_NOT_ALLOWED/);
    await as("authenticated", b); expect(await n(`select count(*) n from horsegpt.animal_transfers where id = $1`, [t]) === 1, "co-owner can't see the sale");
    await as("authenticated", buyerFirst ? buyer : b); expect(await respond(t) === "waiting", "one yes is not enough");
    expect((await owners(h)).some((r) => r.who === o), "the horse moved too early");
    await as("authenticated", buyerFirst ? b : buyer); expect(await respond(t) === "accepted", "both said yes");
    const now = await owners(h); expect(now.length === 1 && now[0].who === buyer, JSON.stringify(now));
    const past = await n(`select count(*) n from horsegpt.animal_ties where animal_id = $1 and role in ('owner', 'co_owner') and status = 'ended' and end_date is not null`, [h]);
    expect(past === 2, "both sellers should keep a dated line");
  }
});
await check("a co-owner's no stops the sale; with no co-owners the buyer's yes is enough", async () => {
  const o = await member(), b = await member(), buyer = await member(); const h = await shared(o, b);
  await as("authenticated", o); const t = (await one(`select transfer_id id from horsegpt.animal_transfer_offer($1, $2)`, [h, buyer])).id;
  await as("authenticated", b); expect(await respond(t, false) === "declined", "declined");
  await as("authenticated", buyer); await mustFail(`select horsegpt.animal_transfer_respond($1, true)`, [t], /HG_NOT_PENDING/);
  await asOwner(); const solo = await horse(o);
  await as("authenticated", o); const s = (await one(`select transfer_id id from horsegpt.animal_transfer_offer($1, $2)`, [solo, buyer])).id;
  await as("authenticated", buyer); expect(await respond(s) === "accepted", "no co-owner to ask");
});
await check("a one-time code sale also waits for the co-owner", async () => {
  const o = await member(), b = await member(), buyer = await member(); const h = await shared(o, b);
  await as("authenticated", o); const t = await one(`select transfer_id id, code from horsegpt.animal_transfer_offer($1)`, [h]);
  await as("authenticated", buyer); await db.query(`select horsegpt.animal_claim_with_code($1)`, [t.code]);
  expect((await owners(h)).some((r) => r.who === o), "the code alone moved the horse");
  await as("authenticated", b); expect(await respond(t.id) === "accepted", "accepted");
  expect((await owners(h))[0].who === buyer, "buyer owns it");
});
await check("Admin can switch the co-owner yes off, and back on", async () => {
  const o = await member(), b = await member(), buyer = await member(); const set = async (v) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = to_jsonb($1::boolean) where key = 'sale_needs_co_owners'`, [v]); };
  const sell = async () => { const h = await shared(o, b); await as("authenticated", o); const t = (await one(`select transfer_id id from horsegpt.animal_transfer_offer($1, $2)`, [h, buyer])).id;
    await as("authenticated", buyer); return respond(t); };
  await set(false); expect(await sell() === "accepted", "off: the buyer's yes is enough");
  await set(true); expect(await sell() === "waiting", "on: the co-owner is asked again");
});
await check("Admin sets the days between owner changes and how many owners a horse can have", async () => {
  const o = await member(), b = await member();
  const set = async (key, v) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = to_jsonb($2::int) where key = $1`, [key, v]); await as("authenticated", o); };
  const h = await horse(o); await as("authenticated", o); await answer(await propose(h, [{ user_id: o, share_pct: 100 }]));
  const two = [h, JSON.stringify([{ user_id: o, share_pct: 60 }, { user_id: b, share_pct: 40 }])];
  await mustFail(`select horsegpt.ownership_change_propose($1, $2)`, two, /HG_COOL_DOWN: wait 7 days/);
  await set("owner_change_wait_days", 3); await mustFail(`select horsegpt.ownership_change_propose($1, $2)`, two, /HG_COOL_DOWN: wait 3 days/);
  await set("owner_change_wait_days", 0); await set("horse_owners_max", 1);
  await mustFail(`select horsegpt.ownership_change_propose($1, $2)`, two, /HG_BAD_LINES: list 1 to 1 owners/);
  await set("horse_owners_max", 20); expect(await propose(h, JSON.parse(two[1])), "no wait and room for two");
  await set("owner_change_wait_days", 7);
});
const status = async (t) => { await asOwner(); return (await one(`select status from horsegpt.animal_transfers where id = $1`, [t])).status; };
const mainOwner = async (h) => { await asOwner(); return (await one(`select owner_id from horsegpt.animals where id = $1`, [h])).owner_id; };
const offer = async (h, seller, buyer) => { await as("authenticated", seller); return (await one(`select transfer_id id from horsegpt.animal_transfer_offer($1, $2, current_date)`, [h, buyer])).id; };
const claim = async (h, who) => { await as("authenticated", who); return (await one(`select horsegpt.animal_claim($1, $2) id`, [h, `${who}/papers.pdf`])).id; };
async function plainCoOwner(h, seller, who) {
  await as("authenticated", seller); const tie = (await one(`select horsegpt.tie_add(p_animal => $1, p_role => 'co_owner', p_permission => 'edit', p_party_user => $2) id`, [h, who])).id;
  await as("authenticated", who); await one(`select horsegpt.tie_respond($1, true)`, [tie]);
  return tie;
}
await check("a claim the owner accepts waits for the co-owner, who can stop it, and nobody stays on by mistake", async () => {
  for (const yes of [true, false]) {
    const o = await member(), b = await member(), buyer = await member(); const h = await shared(o, b); const t = await claim(h, buyer);
    await as("authenticated", b); await mustFail(`select horsegpt.animal_transfer_respond($1, true)`, [t], /HG_NOT_ALLOWED/);
    expect(await n(`select count(*) n from horsegpt.animal_transfers where id = $1`, [t]) === 0, "a co-owner sees a claim the owner hasn't answered");
    await as("authenticated", o); expect(await respond(t) === "waiting", "the owner's yes alone moved the horse");
    expect(await mainOwner(h) === o, "moved too early");
    await as("authenticated", b); expect(await n(`select count(*) n from horsegpt.animal_transfers where id = $1`, [t]) === 1, "the co-owner can't see what they are asked");
    expect(await respond(t, yes) === (yes ? "accepted" : "declined"), "the co-owner's answer");
    expect(await mainOwner(h) === (yes ? buyer : o), "wrong owner");
    expect((await owners(h)).length === (yes ? 1 : 2), "the co-owner's line");
  }
});
await check("a claim staff approve swaps the main owner only: co-owners keep their shares", async () => {
  const o = await member(), b = await member(), buyer = await member(), boss = await member(); const h = await shared(o, b);
  await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [boss]);
  const t = await claim(h, buyer);
  await as("authenticated", boss); await one(`select horsegpt.admin_decide_claim($1::uuid, true)`, [t]);
  const now = Object.fromEntries((await owners(h)).map((r) => [r.who, r.s]));
  expect(now[buyer] === 60 && now[b] === 40 && !(o in now), JSON.stringify(now));
});
await check("a share change sent before the horse changed hands is over", async () => {
  const o = await member(), b = await member(), buyer = await member(), boss = await member(); const h = await shared(o, b);
  await as("authenticated", o); const c = await propose(h, [{ user_id: o, share_pct: 50 }, { user_id: b, share_pct: 50 }]);
  await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [boss]);
  const t = await claim(h, buyer);
  await as("authenticated", boss); await one(`select horsegpt.admin_decide_claim($1::uuid, true)`, [t]);
  await as("authenticated", b); await mustFail(`select horsegpt.ownership_change_answer($1, true)`, [c], /HG_NOT_PENDING/);
  expect((await owners(h)).find((r) => r.who === buyer)?.s === 60, "the new owner's share moved without them");
});
await check("a co-owner with no share number can't be removed, dropped or sold past", async () => {
  const o = await member(), b = await member(), buyer = await member(); const h = await horse(o); const tie = await plainCoOwner(h, o, b);
  const t = await offer(h, o, buyer);
  await as("authenticated", o); await mustFail(`select horsegpt.tie_end($1)`, [tie], /HG_NOT_ALLOWED/);
  await as("authenticated", buyer); expect(await respond(t) === "waiting", "sold past them");
  await as("authenticated", b); expect(await respond(t, false) === "declined", "their no");
  await as("authenticated", o); const c = await propose(h, [{ user_id: o, share_pct: 100 }]);
  expect((await owners(h)).length === 2, "dropped unasked");
  await as("authenticated", b); expect(await answer(c) === "done", "their yes");
  expect((await owners(h)).length === 1, "still on");
});
await check("someone who became a co-owner after a share change was sent is asked before it goes through", async () => {
  const o = await member(), b = await member(), late = await member(); const h = await horse(o);
  await as("authenticated", o); const c = await propose(h, [{ user_id: o, share_pct: 60 }, { user_id: b, share_pct: 40 }]);
  await plainCoOwner(h, o, late);
  await as("authenticated", b); expect(await answer(c) === "waiting", "the late co-owner was not asked");
  await as("authenticated", late); expect(await answer(c) === "done", "their yes finishes it");
  const now = (await owners(h)).map((r) => r.who); expect(now.length === 2 && !now.includes(late), JSON.stringify(now));
});
await check("a sale never gets stuck: it goes through when the last one asked leaves, or the buyer finishes it once Admin turns the rule off", async () => {
  const o = await member(), b = await member(), buyer = await member(); const h = await shared(o, b); const t = await offer(h, o, buyer);
  await as("authenticated", buyer); expect(await respond(t) === "waiting", "waits");
  await asOwner(); const tie = (await one(`select id from horsegpt.animal_ties where animal_id = $1 and role = 'co_owner' and status = 'active'`, [h])).id;
  await as("authenticated", b); await one(`select horsegpt.tie_end($1)`, [tie]);
  expect(await status(t) === "accepted" && await mainOwner(h) === buyer, "stuck after the co-owner left");
  const [o2, b2, buyer2] = [await member(), await member(), await member()]; const h2 = await shared(o2, b2); const t2 = await offer(h2, o2, buyer2);
  await as("authenticated", buyer2); await respond(t2);
  await asOwner(); await db.query(`update horsegpt.system_settings set value = 'false'::jsonb where key = 'sale_needs_co_owners'`);
  await as("authenticated", buyer2); expect((await rows(`select * from horsegpt.sale_answers($1)`, [t2])).length === 0, "nobody left to ask");
  expect(await respond(t2) === "accepted" && await mainOwner(h2) === buyer2, "stuck after the rule went off");
});
await check("when a business page on the list changes hands or is deleted, the waiting change is over and nobody loses a share", async () => {
  for (const [sql, gone] of [[`update horsegpt.profiles set owner_id = $2 where id = $1`, false], [`delete from horsegpt.profiles where id = $1 and $2::uuid is not null`, true]]) {
    const o = await member(), b = await member(), x = await member(), other = await member(); const llc = await page(x); const h = await shared(o, b);
    await as("authenticated", o); const c = await propose(h, [{ user_id: o, share_pct: 50 }, { user_id: b, share_pct: 25 }, { profile_id: llc, share_pct: 25 }]);
    await asOwner(); await db.query(`select set_config('horsegpt.allow_page_admin', 'on', true)`); await db.query(sql, [llc, other]);
    await as("authenticated", b);
    if (gone) await mustFail(`select horsegpt.ownership_change_answer($1, true)`, [c], /HG_NOT_PENDING/); else expect(await answer(c) === "cancelled", "the old list was still good");
    await asOwner(); expect((await one(`select status from horsegpt.ownership_changes where id = $1`, [c])).status === "cancelled", "still open");
    const now = Object.fromEntries((await owners(h)).map((r) => [r.who, r.s])); expect(now[o] === 60 && now[b] === 40, JSON.stringify(now));
  }
});
const close = async (who, how = 'closed') => { await asOwner(); await db.query(`select set_config('horsegpt.allow_status_change', 'on', true)`); await db.query(`update horsegpt.accounts set status = $2 where user_id = $1`, [who, how]); };
const coTie = async (h) => { await asOwner(); return (await one(`select id from horsegpt.animal_ties where animal_id = $1 and role = 'co_owner' and status = 'active'`, [h])).id; };
await check("the owner can take back their yes to a claim while a co-owner is asked, and nobody else can", async () => {
  const o = await member(), b = await member(), buyer = await member(), x = await member(); const h = await shared(o, b); const t = await claim(h, buyer);
  await as("authenticated", o); await mustFail(`select horsegpt.animal_transfer_cancel($1)`, [t], /HG_NOT_PENDING/);
  expect(await respond(t) === "waiting", "waits");
  for (const who of [b, x]) { await as("authenticated", who); await mustFail(`select horsegpt.animal_transfer_cancel($1)`, [t], /HG_NOT_PENDING/); }
  await as("authenticated", o); await one(`select horsegpt.animal_transfer_cancel($1)`, [t]);
  expect(await status(t) === "cancelled" && await mainOwner(h) === o, "not cancelled");
});
await check("staff take off the share of a member whose account is closed, never of one who can answer, and it is logged", async () => {
  const o = await member(), b = await member(), buyer = await member(), boss = await member(); const h = await shared(o, b); const t = await offer(h, o, buyer);
  await as("authenticated", buyer); expect(await respond(t) === "waiting", "waits"); const tie = await coTie(h);
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [boss]);
  const end = [`select horsegpt.admin_end_share($1, 'Account closed, owner asked us')`, [tie]];
  await as("authenticated", boss); await mustFail(...end, /HG_NOT_ALLOWED/);
  await close(b, 'frozen'); await as("authenticated", boss); await mustFail(...end, /HG_NOT_ALLOWED/);
  await close(b);
  await as("authenticated", o); await mustFail(...end, /Only an admin/); expect((await rows(`select * from horsegpt.admin_member_shares($1)`, [b])).length === 0, "a member saw the staff list");
  await as("authenticated", boss); const [s] = await rows(`select tie_id, share_pct::float pct, sale_waits from horsegpt.admin_member_shares($1)`, [b]);
  expect(s.tie_id === tie && s.pct === 40 && s.sale_waits, JSON.stringify(s));
  await mustFail(`select horsegpt.admin_end_share($1, 'no')`, [tie], /HG_REASON_REQUIRED/);
  await one(...end); await mustFail(...end, /HG_NOT_FOUND/);
  expect(await status(t) === "accepted" && await mainOwner(h) === buyer, "the sale is still stuck");
  expect((await one(`select count(*)::int c from horsegpt.audit_log where action = 'horse.share_end' and actor = $1 and target_id = $2`, [boss, h])).c === 1, "not logged");
});
await check("an owner who is also staff can't take a co-owner off their own horse without their yes", async () => {
  const o = await member(), b = await member(); const h = await shared(o, b); const tie = await coTie(h);
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [o]);
  await as("authenticated", o); await mustFail(`select horsegpt.tie_end($1)`, [tie], /HG_NOT_ALLOWED/); await mustFail(`select horsegpt.admin_end_share($1, 'Wanted them gone')`, [tie], /HG_NOT_ALLOWED/);
  expect((await owners(h)).length === 2, "the co-owner is gone");
});
await check("a buyer whose account closed after their yes ends the sale, and the co-owner can leave", async () => {
  const o = await member(), b = await member(), buyer = await member(); const h = await shared(o, b); const t = await offer(h, o, buyer);
  await as("authenticated", buyer); await respond(t); const tie = await coTie(h); await close(buyer);
  await as("authenticated", b); await one(`select horsegpt.tie_end($1)`, [tie]);
  expect(await status(t) === "cancelled" && await mainOwner(h) === o && (await owners(h)).length === 1, "stuck");
});
await check("a claim staff approve hands over the part the old owner held through their own business", async () => {
  const o = await member(), b = await member(), buyer = await member(), boss = await member(); const mine = await page(o); const h = await horse(o);
  await as("authenticated", o); const c = await propose(h, [{ profile_id: mine, share_pct: 60 }, { user_id: b, share_pct: 40 }]);
  await as("authenticated", b); await answer(c); await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [boss]);
  const t = await claim(h, buyer); await as("authenticated", boss); await one(`select horsegpt.admin_decide_claim($1::uuid, true)`, [t]);
  const now = Object.fromEntries((await owners(h)).map((r) => [r.who, r.s])); expect(now[buyer] === 60 && now[b] === 40 && Object.keys(now).length === 2, JSON.stringify(now));
});
await check("a member number finds its member, and nobody blocked, closed or under 18", async () => {
  const me = await member(), x = await member(), shut = await member(), teen = await member(), foe = await member(); await close(shut);
  await db.query(`alter table horsegpt.accounts disable trigger user`); await db.query(`update horsegpt.accounts set adult_on = current_date + 400 where user_id = $1`, [teen]); await db.query(`alter table horsegpt.accounts enable trigger user`); await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [foe, me]);
  const no = async (who) => { await asOwner(); return (await one(`select member_no::text no from horsegpt.accounts where user_id = $1`, [who])).no; };
  const found = async (who) => { const n = await no(who); await as("authenticated", me); return (await rows(`select user_id from horsegpt.member_by_number($1)`, [n])).map((r) => r.user_id).join() === who; };
  expect(await found(x), "not found by number"); for (const who of [me, shut, teen, foe]) expect(!(await found(who)), "found someone the name search hides");
});
await finish();
