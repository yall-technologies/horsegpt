// A card's pedigree, the days to appeal a claim, and a parent's yes when a teen sells a horse.
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { randomUUID } from "node:crypto";
import { expect, horse, makeInvite, member, n, one, rows, tie } from "./harness/screen_gaps-helpers.mjs";

const set = async (key, value) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, JSON.stringify(value)]); };
const teenOf = async (...parents) => {
  await asOwner();
  const teen = randomUUID(), email = `${teen}@example.test`;
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [teen, email, { invite_code: await makeInvite(email), first_name: "Sample", last_name: "Teen", residence_state: "UT", is_18_plus: false, age_group: "13_17" }]);
  for (const p of parents) await db.query(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
    select gp.link_id, gt.link_id, now() from horsegpt_lockbox.links gp, horsegpt_lockbox.links gt where gp.user_id = $1 and gt.user_id = $2`, [p, teen]);
  return teen;
};
const offer = async (who, h, to) => { await as("authenticated", who); return (await one(`select transfer_id id from horsegpt.animal_transfer_offer($1, $2)`, [h, to])).id; };
const say = async (who, id, yes = true) => { await as("authenticated", who); return (await one(`select horsegpt.animal_transfer_respond($1, $2) s`, [id, yes])).s; };
const asked = async (who, id) => { await as("authenticated", who); return rows(`select signer, said_yes from horsegpt.sale_answers($1)`, [id]); };
const owner = async (h) => { await asOwner(); return (await one(`select owner_id from horsegpt.animals where id = $1`, [h])).owner_id; };

await check("a card shows ancestors only while it is open and only when sire and dam were ticked", async () => {
  const o = await member(); const h = await horse(o);
  await db.query(`update horsegpt.animals set sire = 'Sample Sire', dam = 'Sample Dam' where id = $1`, [h]);
  const make = async (parts) => { await as("authenticated", o); return (await one(`select horsegpt.horse_card_make($1, 'Hauler', $2::text[], '{}'::uuid[], null, current_date + 7) t`, [h, parts])).t; };
  const see = async (t) => { await as("service_role"); return (await one(`select horsegpt.horse_card_pedigree($1) v`, [t])).v; };
  const bare = await make([]), full = await make(["pedigree"]);
  expect(await see(bare) === null && await see("nothing") === null, "a card without sire and dam shows them");
  const v = await see(full); expect(v.rows.map((r) => r.name).sort().join() === "Sample Dam,Sample Sire", JSON.stringify(v));
  await as("authenticated", o); await mustFail(`select horsegpt.horse_card_pedigree($1)`, [full], /permission denied/);
  await asOwner(); await db.query(`update horsegpt.horse_cards set stopped_at = now()`); expect(await see(full) === null, "a closed card still shows them");
});
await check("the days to appeal follow the Admin setting", async () => {
  const o = await member(); const h = await horse(o);
  const fix = (await one(`insert into horsegpt.data_fixes (reporter, target_kind, target_id, kind, field, suggested_value, status, reviewed_at)
    values ($1, 'animal', $2, 'fix', 'color', 'Bay', 'rejected', now() - interval '12 days') returning id`, [o, h])).id;
  const sql = `select horsegpt.records_appeal_claim($1, 'New proof')`;
  await as("authenticated", o); await mustFail(sql, [fix], /HG_TOO_LATE: appeals are open for 10 days/);
  await set("claim_appeal_days", 14); await as("authenticated", o); await db.query(sql, [fix]);
});
await check("the switch starts off: a teen's sale needs the seller and the buyer only", async () => {
  const p = await member(), b = await member(); const teen = await teenOf(p); const h = await horse(teen);
  const id = await offer(teen, h, b); await asOwner(); expect(await n(`select count(*) n from horsegpt.notifications where user_id = $1 and kind = 'sale_to_sign'`, [p]) === 0, "asked while off");
  expect(await say(b, id) === "accepted" && await owner(h) === b, "the sale should go through");
});
await check("on: the sale waits for one parent, and the buyer never learns who that is", async () => {
  await set("horse_sale_needs_parent", true);
  const p = await member(), q = await member(), b = await member(), x = await member(); const teen = await teenOf(p, q); const h = await horse(teen);
  const id = await offer(teen, h, b);
  await asOwner(); expect(await n(`select count(*) n from horsegpt.notifications where kind = 'sale_to_sign' and user_id in ($1, $2)`, [p, q]) === 2, "both parents are told");
  expect(await say(b, id) === "waiting" && await owner(h) === teen, "it went through without a parent");
  const seen = await asked(b, id); expect(seen.length === 1 && seen[0].signer === teen && seen[0].said_yes === false, JSON.stringify(seen));
  expect((await asked(teen, id)).length === 2 && (await asked(x, id)).length === 0, "the seller sees their parents, a stranger sees nothing");
  await as("authenticated", x); await mustFail(`select horsegpt.animal_transfer_respond($1, true)`, [id], /HG_NOT_ALLOWED/);
  await as("authenticated", p); expect(await n(`select count(*) n from horsegpt.animal_transfers where id = $1`, [id]) === 1, "the parent can't open it");
  expect(await say(p, id) === "accepted" && await owner(h) === b, "one parent's yes is enough");
});
await check("on: a parent's no ends the sale, a pending or ended link can't answer, and an adult's sale is as before", async () => {
  await set("horse_sale_needs_parent", true);
  const p = await member(), old = await member(), b = await member(), adult = await member(); const teen = await teenOf(p, old); const h = await horse(teen);
  await db.query(`update horsegpt_lockbox.guardian_links set ended_at = now() where guardian_link = (select link_id from horsegpt_lockbox.links where user_id = $1)`, [old]);
  const id = await offer(teen, h, b); await as("authenticated", old); await mustFail(`select horsegpt.animal_transfer_respond($1, true)`, [id], /HG_NOT_ALLOWED/);
  expect(await say(p, id, false) === "declined" && await owner(h) === teen, "a no should end it");
  const mine = await horse(adult); expect(await say(b, await offer(adult, mine, b)) === "accepted", "an adult's sale waited");
});
await check("on: age follows the birthday, so a member who turned 18 sells on their own", async () => {
  await set("horse_sale_needs_parent", true);
  const p = await member(), b = await member(); const teen = await teenOf(p);
  const turns = async (days) => { await asOwner(); await db.query(`alter table horsegpt.accounts disable trigger accounts_guard_age`); await db.query(`update horsegpt.accounts set adult_on = current_date + $2::int where user_id = $1`, [teen, days]); };
  await turns(30); expect(await say(b, await offer(teen, await horse(teen), b)) === "waiting", "a teen by birth date should wait");
  await turns(-1); expect(await say(b, await offer(teen, await horse(teen), b)) === "accepted", "an 18-year-old still waits");
});
await check("on: a parent who buys the horse, or who co-owns it, says yes once", async () => {
  await set("horse_sale_needs_parent", true);
  const p = await member(), b = await member(); const teen = await teenOf(p);
  const gift = await horse(teen); expect(await say(p, await offer(teen, gift, p)) === "accepted", "a parent buying it is enough");
  const h = await horse(teen); await tie(teen, h, "co_owner", p); const id = await offer(teen, h, b);
  expect(await say(b, id) === "waiting" && await say(p, id) === "accepted", "one yes should cover both");
});
await check("on: a yes before the buyer's yes, and a claim the teen agrees to, both wait the same way", async () => {
  await set("horse_sale_needs_parent", true);
  const p = await member(), b = await member(); const teen = await teenOf(p);
  const h = await horse(teen); const id = await offer(teen, h, b); expect(await say(p, id) === "waiting" && await say(b, id) === "accepted", "either order works");
  const c = await horse(teen); await asOwner();
  const claim = (await one(`insert into horsegpt.animal_transfers (animal_id, kind, from_user, to_user, created_by, proof_path) values ($1, 'claim', $2, $3, $3, 'x') returning id`, [c, teen, b])).id;
  expect(await say(teen, claim) === "waiting" && await say(p, claim) === "accepted" && await owner(c) === b, "the claim should wait for the parent");
});
await check("on: nothing the buyer can read names the parent, after a yes, after a no and after the horse changed hands", async () => {
  await set("horse_sale_needs_parent", true);
  const p = await member(), b = await member(); const teen = await teenOf(p);
  const reads = async (id, h) => { await as("authenticated", b);
    const all = [...await rows(`select to_jsonb(t) j from horsegpt.animal_transfers t where id = $1`, [id]), ...await rows(`select to_jsonb(r) j from horsegpt.horse_revisions r where animal_id = $1`, [h]),
      ...await rows(`select to_jsonb(x) j from horsegpt.notifications x`), ...await rows(`select to_jsonb(x) j from horsegpt.people_history x where animal_id = $1`, [h]), ...await rows(`select to_jsonb(s) j from horsegpt.sale_answers($1) s`, [id])];
    expect(all.length > 0 && !JSON.stringify(all).includes(p), "the buyer reads the parent's account id"); };
  const yes = await horse(teen); const a = await offer(teen, yes, b); expect(await say(p, a) === "waiting", "the buyer still has to answer"); await reads(a, yes);
  await say(b, a); await reads(a, yes);
  const last = await horse(teen); const c = await offer(teen, last, b); await say(b, c); expect(await say(p, c) === "accepted", "the parent answered last"); await reads(c, last);
  expect((await one(`select auth.uid() u`)).u === b, "the test should still be the buyer");
  await as("authenticated", b); expect(await n(`select count(*) n from horsegpt.people_history where animal_id = $1`, [last]) > 0, "the new owner reads who came and went");
  expect(await n(`select count(*) n from horsegpt.horse_revisions where animal_id = $1 and field = 'owner_id'`, [last]) === 1, "the new owner reads the history");
  const no = await horse(teen); const d = await offer(teen, no, b); await say(p, d, false); await reads(d, no);
  await asOwner(); const kept = await horse(teen);
  const claim = (await one(`insert into horsegpt.animal_transfers (animal_id, kind, from_user, to_user, created_by, proof_path) values ($1, 'claim', $2, $3, $3, 'x') returning id`, [kept, teen, b])).id;
  await say(teen, claim); await say(p, claim, false); await reads(claim, kept);
  await as("authenticated", b); await mustFail(`select * from horsegpt_lockbox.sale_parent_answers`, [], /permission denied/);
  await as("authenticated", p); expect((await one(`select horsegpt.my_data_export() v`)).v.answers_on_my_teens_sales.length === 4, "a parent's own answers are in their download");
});
await check("on: after a parent's answer the rest of the request still knows who is signed in", async () => {
  await set("horse_sale_needs_parent", true);
  const p = await member(), b = await member(); const teen = await teenOf(p); const id = await offer(teen, await horse(teen), b);
  await say(p, id); expect((await one(`select auth.uid() u`)).u === p, "signed out half way");
  const mine = await horse(p); await as("authenticated", p); await db.query(`update horsegpt.animals set color = 'Bay' where id = $1`, [mine]);
  await asOwner(); expect(await n(`select count(*) n from horsegpt.horse_revisions where animal_id = $1 and changed_by = $2`, [mine, p]) > 0, "their own later change has no name on it");
});
await check("on: a parent who is asked reads the name of a private horse, and only then", async () => {
  await set("horse_sale_needs_parent", true);
  const p = await member(), b = await member(), x = await member(); const teen = await teenOf(p); const h = await horse(teen, "private");
  const names = async (who) => { await as("authenticated", who); return rows(`select * from horsegpt.sale_horses_asked()`); };
  expect((await names(p)).length === 0, "nobody asked yet");
  const id = await offer(teen, h, b); const seen = await names(p); expect(seen.length === 1 && seen[0].animal_id === h && seen[0].name.startsWith("Sample"), JSON.stringify(seen));
  expect((await names(x)).length === 0 && (await names(b)).length === 0, "only the parent is asked");
  await say(p, id, false); expect((await names(p)).length === 0, "answered, so no longer asked");
});
await finish();
