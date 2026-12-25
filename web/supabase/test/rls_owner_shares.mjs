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
await finish();
