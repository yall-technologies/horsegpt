// Accounts and plans beside Horse Health, Messages and Directory (20261226213900): the download holds every app's part, and deleting an account works with what those apps keep.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_accounts_joined.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, member, one, page } from "./harness/profiles_social-helpers.mjs";
import { business, once, run } from "./harness/biz-helpers.mjs";
import { follow, send } from "./harness/messages-helpers.mjs";

const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const go = async (id) => { await asOwner(); await db.query("delete from auth.users where id = $1", [id]); };
const same = (got, want, why) => assert(JSON.stringify(got) === JSON.stringify(want), `${why}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
/** Rows as they stand after real use, put in past the guards that write in whoever is signed in. */
const saved = async (fn) => { await asOwner(); await db.query("set local session_replication_role = replica"); const r = await fn(); await db.query("set local session_replication_role = origin"); return r; };
const add = async (table, row) => one(`insert into ${table} (${Object.keys(row).join(", ")}) values (${Object.keys(row).map((_, i) => `$${i + 1}`).join(", ")}) returning *`, Object.values(row));
const horse = async (owner) => { await as("authenticated", owner); return (await one("insert into horsegpt.animals (name) values ('Sample Dusty Echo') returning id")).id; };
const today = new Date().toISOString().slice(0, 10);
const care = (by, more) => add("horsegpt.care_records", { created_by: by, area_code: "health", kind: "vet_visit", title: "Sample visit", ...more });

await check("the download has the parts of Accounts, Horse Health and Messages side by side, and only the member can ask for it", async () => {
  await asOwner();
  const me = await member();
  await as("authenticated", me);
  const x = (await one("select horsegpt.my_data_export() x")).x;
  for (const k of ["cards", "earned_questions", "parent_links", "page_helpers", "chat_choices", "messages_sent", "horse_milestones", "account"]) assert(k in x, `${k} is missing`);
  await mustFail("select horsegpt.accounts_my_data()", [], /permission denied/);
});

await check("a care record staff typed keeps its history, and one that was removed can still be put back by the horse's owner", async () => {
  const [staff, owner] = [await member(), await member()];
  const mare = await horse(owner);
  const old = await saved(async () => {
    const r = await care(staff, { animal_id: mare });
    const before = (await one("select to_jsonb(c) b from horsegpt.care_records c where c.id = $1", [r.id])).b;
    await db.query("delete from horsegpt.care_records where id = $1", [r.id]);
    return add("horsegpt.care_record_history", { record_id: r.id, animal_id: mare, area_code: "health", action: "removed", before, written_by: staff });
  });
  const watch = await saved(() => add("horsegpt.health_watches", { animal_id: mare, starts_on: today, ends_on: today, checks_a_day: 2, created_by: staff }));
  await go(staff);
  same(await rows("select written_by from horsegpt.care_record_history where id = $1", [old.id]), [{ written_by: owner }], "the history");
  same(await rows("select created_by from horsegpt.health_watches where id = $1", [watch.id]), [{ created_by: owner }], "the fever watch");
  await as("authenticated", owner);
  await db.query("select horsegpt.care_record_put_back($1)", [old.id]);
  same(await rows("select title, created_by from horsegpt.care_records where animal_id = $1", [mare]), [{ title: "Sample visit", created_by: owner }], "the record put back");
});

await check("a review staff hid stays hidden when they go, and a review goes with the member who wrote it", async () => {
  const [staff, writer, owner] = [await member(), await member(), await member()];
  const shop = await page(owner);
  await saved(() => add("horsegpt.biz_reviews", { profile_id: shop, reviewer_id: writer, stars: 1, hidden_at: new Date(), hidden_by: staff }));
  await go(staff);
  same(await rows("select hidden_at is not null hidden, hidden_by from horsegpt.biz_reviews where profile_id = $1", [shop]), [{ hidden: true, hidden_by: null }], "the review");
  await go(writer);
  assert((await rows("select 1 from horsegpt.biz_reviews where profile_id = $1", [shop])).length === 0, "the review stayed");
});

await check("an owner with a team, a planned cross, breedings and a co-owner's group on their horse can be deleted; the group keeps its words", async () => {
  const [owner, partner, breeder] = [await member(), await member(), await member()];
  const barn = await page(owner), mare = await horse(owner), stud = await horse(breeder);
  const group = await saved(async () => {
    for (const u of [owner, partner]) await add("horsegpt.barn_members", { barn_id: barn, user_id: u, role: "manager", invited_by: owner, accepted_at: new Date() });
    await add("horsegpt.planned_crosses", { owner_id: owner, mare_animal_id: mare, stallion_animal_id: stud });
    await add("horsegpt.breedings", { created_by: partner, season_year: 2026, mare_animal_id: mare, stallion_name: "Sample Stallion" });
    await add("horsegpt.breedings", { created_by: breeder, season_year: 2026, mare_animal_id: mare, stallion_animal_id: stud });
    const g = await add("horsegpt.groups", { owner_id: partner, slug: `sample-${partner.slice(0, 8)}`, name: "Sample owners", kind: "ownership", animal_id: mare });
    await add("horsegpt.group_posts", { group_id: g.id, author: partner, body: "Sample words" });
    return g.id;
  });
  await go(owner);
  same(await rows("select kind, animal_id from horsegpt.groups where id = $1", [group]), [{ kind: "other", animal_id: null }], "the co-owner's group");
  same(await rows("select body from horsegpt.group_posts where group_id = $1", [group]), [{ body: "Sample words" }], "its words");
  same(await rows("select created_by, mare_animal_id from horsegpt.breedings where stallion_animal_id = $1", [stud]), [{ created_by: breeder, mare_animal_id: null }], "the other owner's breeding");
  assert((await rows("select 1 from auth.users where id = any ($1)", [[partner, breeder]])).length === 2, "somebody else went too");
});

await check("a member with a paid plan can be deleted, whichever of their links the database empties first; the plan's line stays", async () => {
  await asOwner();
  const payer = await member();
  const sub = await saved(async () => {
    const intent = await add("horsegpt.checkout_intents", { account_id: payer, beneficiary_id: payer, plan_slug: "plus", billing_interval: "month", renewal_consent_at: new Date(), renewal_terms_version: "sample", consent_text_hash: "a".repeat(64) });
    return add("horsegpt.subscriptions", { account_id: payer, beneficiary_id: payer, plan_slug: "plus", intent_id: intent.id, stripe_subscription_id: `sub_${payer.replaceAll("-", "")}`, status: "active" });
  });
  for (const c of ["account_id", "beneficiary_id"]) { // made again, so the checkout goes last
    await db.query(`alter table horsegpt.checkout_intents drop constraint checkout_intents_${c}_fkey, add constraint checkout_intents_${c}_fkey foreign key (${c}) references auth.users (id) on delete cascade`);
  }
  await go(payer);
  same(await rows("select account_id, beneficiary_id, intent_id from horsegpt.subscriptions where id = $1", [sub.id]), [{ account_id: null, beneficiary_id: null, intent_id: null }], "the plan's line");
});

// What the Page helpers screen tells a member before they add somebody. If this changes, change those words too.
await check("a page helper sees a business page's clients, jobs, prices and visit notes; a stranger, or a helper taken off, sees none of them", async () => {
  const b = await business();
  await asOwner();
  const [helper, stranger] = [await member(), await member()];
  await db.query("insert into horsegpt.delegates (owner_id, delegate_id) values ($1, $2)", [b.owner, helper]);
  const client = await once(b.owner, "biz_client_save", b.id, { name: "Sample Client", phone: "555-0100", note: "Sample gate code" });
  await once(b.owner, "biz_workbook_save", b.id, { client, kind: "farrier", horse_name: "Sample Dusty Echo", answers: { note: "Sample visit note" } });
  await saved(() => add("horsegpt.biz_jobs", { profile_id: b.id, what: "Sample trim", total_cents: 4500, stage: "paid", paid_at: new Date() }));
  const sees = async (who) => [
    (await run(who, "biz_clients_of", b.id)).map((c) => [c.name, c.phone, c.note]),
    (await run(who, "biz_jobs_of", b.id)).map((j) => [j.what, j.total_cents]),
    (await run(who, "biz_workbooks_of", b.id)).map((w) => w.answers.note),
  ];
  const all = [[["Sample Client", "555-0100", "Sample gate code"]], [["Sample trim", 4500]], ["Sample visit note"]];
  same(await sees(b.owner), all, "the owner");
  same(await sees(helper), all, "the helper");
  const refused = async (who) => { for (const f of ["biz_clients_of", "biz_jobs_of", "biz_workbooks_of", "biz_numbers"]) { await as("authenticated", who); await mustFail(`select horsegpt.${f}($1)`, [b.id], /HG_NOT_YOURS/); } };
  await refused(stranger);
  await asOwner();
  await db.query("delete from horsegpt.delegates where owner_id = $1", [b.owner]);
  await refused(helper);
});

await check("a page helper can't see the owner's messages, wallet or own horses' health records", async () => {
  const b = await business();
  await asOwner();
  const [helper, friend] = [await member(), await member()];
  await db.query("insert into horsegpt.delegates (owner_id, delegate_id) values ($1, $2)", [b.owner, helper]);
  await follow(friend, b.owner); await follow(b.owner, friend);
  const chat = await once(b.owner, "dm_open", friend);
  await send(b.owner, chat, "Sample private words");
  await once(b.owner, "lane4_ensure_wallet");
  const mare = await horse(b.owner);
  await db.query("insert into horsegpt.care_records (animal_id, area_code, kind, title) values ($1, 'health', 'vet_visit', 'Sample visit')", [mare]);
  const sees = async (who) => [
    (await run(who, "msg_inbox")).length,
    (await run(who, "msg_list", chat)).length,
    (await rows("select 1 from horsegpt.cash_wallets where owner_id = $1", [b.owner])).length,
    (await rows("select 1 from horsegpt.pay_accounts where owner_id = $1", [b.owner])).length,
    (await rows("select 1 from horsegpt.care_records where animal_id = $1", [mare])).length,
  ];
  same(await sees(b.owner), [1, 1, 1, 1, 1], "the owner");
  same(await sees(helper), [0, 0, 0, 0, 0], "the helper");
});

await finish();
