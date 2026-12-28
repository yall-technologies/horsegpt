// A linked parent's yes on a teen's horse sale: whose yes counts, whose doesn't, and what a sale does when things changed while it waited.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_horse_sale_parent.mjs
import { randomUUID } from "node:crypto";
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { expect, horse, makeInvite, member, one } from "./harness/screen_gaps-helpers.mjs";

const parentNeeded = async () => { await asOwner(); await db.query(`update horsegpt.system_settings set value = 'true'::jsonb where key = 'horse_sale_needs_parent'`); };
const owner = async (h) => { await asOwner(); return (await one(`select owner_id o from horsegpt.animals where id = $1`, [h])).o; };
const offer = async (seller, h, to) => { await as("authenticated", seller); return one(`select transfer_id id, code from horsegpt.animal_transfer_offer($1, $2)`, [h, to]); };
const say = async (who, id, yes = true) => { await as("authenticated", who); return (await one(`select horsegpt.animal_transfer_respond($1, $2) s`, [id, yes])).s; };
async function teen() {
  await asOwner(); const id = randomUUID(), email = `${id}@example.test`;
  const meta = { invite_code: await makeInvite(email), first_name: "Sample", last_name: "Teen", residence_state: "UT", is_18_plus: false, age_group: "13_17" };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
async function link(parent, child, approved = true) {
  await asOwner();
  await db.query(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
    select p.link_id, c.link_id, case when $3 then now() end from horsegpt_lockbox.links p, horsegpt_lockbox.links c where p.user_id = $1 and c.user_id = $2`, [parent, child, approved]);
}
/** A teen with one linked parent, a buyer, and the teen's horse offered to that buyer. */
async function waitingSale() {
  await parentNeeded(); const parent = await member(), buyer = await member(), seller = await teen(); await link(parent, seller);
  const h = await horse(seller); return { parent, buyer, seller, h, id: (await offer(seller, h, buyer)).id };
}

await check("a link that isn't approved yet can't answer, and nobody waits for it", async () => {
  await parentNeeded(); const parent = await member(), buyer = await member(), seller = await teen(); await link(parent, seller, false);
  const { id } = await offer(seller, await horse(seller), buyer);
  await as("authenticated", parent); await mustFail(`select horsegpt.animal_transfer_respond($1, true)`, [id], /HG_NOT_ALLOWED/);
  expect(await say(buyer, id) === "accepted", "the sale waited for a link nobody approved");
});

await check("a parent whose own account is closed isn't waited for", async () => {
  const { parent, buyer, id } = await waitingSale(); await asOwner();
  await db.query(`alter table horsegpt.accounts disable trigger user`);
  await db.query(`update horsegpt.accounts set status = 'closed' where user_id = $1`, [parent]);
  await db.query(`alter table horsegpt.accounts enable trigger user`);
  expect(await say(buyer, id) === "accepted", "the sale waited for a closed account");
});

await check("a parent's no never counts as a yes, before or after the buyer's answer", async () => {
  const first = await waitingSale();
  expect(await say(first.parent, first.id, false) === "declined" && await owner(first.h) === first.seller, "a no before the buyer's yes");
  await as("authenticated", first.buyer); await db.query("savepoint late");
  await db.query(`select horsegpt.animal_transfer_respond($1, true)`, [first.id]).catch(() => db.query("rollback to savepoint late"));
  expect(await owner(first.h) === first.seller, "the buyer's later yes sold the horse after a parent's no");
  const second = await waitingSale();
  expect(await say(second.buyer, second.id) === "waiting", "it didn't wait");
  expect(await say(second.parent, second.id, false) === "declined" && await owner(second.h) === second.seller, "a no after the buyer's yes sold the horse");
});

await check("a yes from a parent whose link has ended no longer counts while another parent is linked", async () => {
  const { parent, buyer, seller, h, id } = await waitingSale(); const other = await member(); await link(other, seller);
  expect(await say(parent, id) === "waiting", "it should wait for the buyer"); await asOwner();
  await db.query(`update horsegpt_lockbox.guardian_links set ended_at = now() where guardian_link = (select link_id from horsegpt_lockbox.links where user_id = $1)`, [parent]);
  expect(await say(buyer, id) === "waiting" && await owner(h) === seller, "the old yes still counted");
  expect(await say(other, id) === "accepted" && await owner(h) === buyer, "the linked parent's yes should end the wait");
});

await check("an old offer can't sell a horse that already went to someone else", async () => {
  await asOwner(); const seller = await member(), buyer = await member(), third = await member(); const h = await horse(seller); const { id } = await offer(seller, h, buyer); await asOwner();
  await db.query(`update horsegpt.animal_transfers set buyer_yes_at = now() where id = $1`, [id]);
  await db.query(`select horsegpt._animal_do_transfer($1, $2, current_date, 'test')`, [h, third]);
  expect((await one(`select horsegpt.sale_finish($1) s`, [id])).s === "cancelled" && await owner(h) === third, "the old offer moved the horse");
});

await check("a parent's answers are in that parent's download only", async () => {
  const { parent, buyer, seller, id } = await waitingSale(); await say(parent, id);
  const held = async (who) => { await as("authenticated", who); return (await one(`select horsegpt.my_data_export() v`)).v.answers_on_my_teens_sales.length; };
  expect([await held(parent), await held(buyer), await held(seller)].join() === "1,0,0", "someone else's download holds the parent's answer");
});

await check("a horse handed over by code waits for the parent too", async () => {
  await parentNeeded(); const parent = await member(), buyer = await member(), seller = await teen(); await link(parent, seller);
  const h = await horse(seller), { id, code } = await offer(seller, h, null);
  await as("authenticated", buyer); await db.query(`select horsegpt.animal_claim_with_code($1)`, [code]);
  expect(await owner(h) === seller, "a code got round the parent");
  expect(await say(parent, id) === "accepted" && await owner(h) === buyer, "the parent's yes should finish it");
});

await finish();
