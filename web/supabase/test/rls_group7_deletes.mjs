// Group 7 together: nothing My Horses' second half, Social's second part or the business and club apps keep may stop a horse, a page, a club, a post, a
// website or an account from being taken away. When one goes, the database empties or removes the lines that name it in an order nobody picks: it runs its
// follow-ups by the internal names of its own triggers, which differ from one database to the next. So every removal here is tried in many shuffled orders.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_group7_deletes.mjs   (a superuser, on a throwaway database: it renames internal triggers, and rolls that back)
// It works on its own copy, and what is taken away is saved for real first: Postgres looks at every link of a line again when the line was made in the same transaction.
import { readdirSync, readFileSync } from "node:fs";
import "./harness/own-copy.mjs";
import { as, asOwner, check, db, finish } from "./harness/rls-harness.mjs";
import { admin, birthDate, linkParent, member, page } from "./harness/profiles_social-helpers.mjs";
import { befriend, enter, group, same, val, write } from "./harness/social-helpers.mjs";

const ORDERS = 24, KID_AGE = 9, TEEN_AGE = 15;
const rows = async (sql, args = []) => (await db.query(sql, args)).rows;
const count = async (sql, args = []) => Number(await val(sql, args));
/** Writes one line as the database's owner and hands back its id, if the table has one. */
async function put(table, line) {
  await asOwner();
  const keys = Object.keys(line), out = await rows(`insert into horsegpt.${table} (${keys.join()}) values (${keys.map((_, i) => `$${i + 1}`).join()}) returning *`, Object.values(line));
  return out[0].id;
}
const horse = async (who, name) => { await enter(who); return val("insert into horsegpt.animals (name, sex, color, foal_year, sire, dam) values ($1, 'mare', 'Bay', 2019, 'Sample Sire', 'Sample Dam') returning id", [name]); };

/** One line in every table the three apps added that names a person, a horse, a page, a club or a post. O runs the page and the club, S typed most of it, M is the customer. */
async function world() {
  const w = {};
  await asOwner();
  for (const k of ["O", "S", "M", "P"]) w[k] = await member();
  w.T = await member({ is_18_plus: false, birth_date: birthDate(TEEN_AGE) });
  await linkParent(w.P, w.T);
  for (const [a, b] of [["O", "M"], ["O", "S"], ["S", "M"], ["P", "T"], ["T", "M"]]) await befriend(w[a], w[b]);
  w.page = await page(w.O, "business", "members"); w.shop = await page(w.M, "business", "members");
  await myHorses(w); await office(w); await club(w); await posts(w);
  return w;
}
async function myHorses(w) {
  await asOwner(); await db.query("update horsegpt.system_settings set value = 'true'::jsonb where key in ('horse_dna_orders_on', 'horse_sale_needs_parent')");
  const boss = await admin(); await as("authenticated", boss); await db.query("select horsegpt.admin_dna_price('sample_lab', 'Sample Lab', 4500, true, 'Testing it')");
  w.mare = await horse(w.M, "Sample Mare"); w.colt = await horse(w.T, "Sample Colt"); w.gift = await horse(w.T, "Sample Gift");
  for (const [who, h] of [["M", w.mare], ["T", w.colt], ["T", w.gift]]) { await as("authenticated", w[who]); await db.query("select horsegpt.horse_papers_make($1, 'held')", [h]); await db.query("select horsegpt.horse_dna_ask($1, 'sample_lab')", [h]); }
  await enter(w.T); const sold = await val("select transfer_id from horsegpt.animal_transfer_offer($1, $2)", [w.colt, w.M]); await val("select transfer_id from horsegpt.animal_transfer_offer($1, $2)", [w.gift, w.O]);
  await enter(w.P); same(await val("select horsegpt.animal_transfer_respond($1, true)", [sold]), "waiting", "the parent's yes");
  await enter(w.M); same(await val("select horsegpt.animal_transfer_respond($1, true)", [sold]), "accepted", "the buyer's yes");
}
async function office(w) {
  const page_id = w.page, created_by = w.S, today = "2026-12-26";
  w.offer = await put("page_offers", { page_id, title: "Ten off", kind: "percent", percent_off: 10, code: "TENOFF", created_by });
  await put("page_offer_uses", { offer_id: w.offer, page_id, user_id: w.M, pass: "ABC234", used_at: today, marked_by: w.S }); await put("page_offer_uses", { offer_id: w.offer, page_id, user_id: w.O, pass: "ABC235", marked_by: w.O });
  await put("studio_promo_kits", { business_id: page_id, tier: "starter", offer_id: w.offer });
  await put("business_ai_questions", { business_id: page_id, user_id: w.M, question: "Open on Sunday?", answer: "Yes", answered_by: w.S });
  w.client = await put("crm_people", { page_id, member_id: w.M, created_by }); w.self = await put("crm_people", { page_id, member_id: w.S, created_by });
  for (const person_id of [w.client, w.self]) await put("crm_notes", { page_id, person_id, body: "Called", created_by });
  await enter(w.O); await db.query("select horsegpt.pro_desk_save($1, 'vet', null, null)", [page_id]);
  for (const by of [w.O, w.S]) { // the owner types some of it too: then one leaving empties two names on a line whose page goes as well
    w.patient = await put("pro_horses", { page_id, animal_id: by === w.S ? w.mare : null, person_id: w.client, name: "Sample Mare", created_by: by });
    const stop_id = await put("pro_stops", { page_id, person_id: w.self, day: today, minutes: 30, created_by: by });
    w.visit = await put("pro_visits", { page_id, pro_horse_id: w.patient, stop_id, created_by: by });
    await put("pro_papers", { page_id, pro_horse_id: w.patient, visit_id: w.visit, kind: "coggins", issued_on: today, created_by: by });
    const stock_id = await put("pro_stock", { page_id, name: by === w.S ? "Sedative" : "Wormer", created_by: by });
    await put("pro_stock_moves", { page_id, stock_id, qty: 1, item: "Sedative", why: "used", left_after: 4, pro_horse_id: w.patient, visit_id: w.visit, by_user: by });
  }
  await put("pro_consents", { page_id, animal_id: w.mare, owner_id: w.M, answer: "yes" });
  w.site = await put("yallsify_sites", { page_id, owner_id: w.O, slug: `s-${page_id.slice(0, 8)}`, title: "Sample Ranch" });
  await put("site_leads", { site_id: w.site, page_id, person_id: w.client, name: "Sample Doe", message: "Hello", visitor: "x", email: "doe@example.test" });
  await put("site_news", { site_id: w.site, page_id, title: "New barn", body: "Up", created_by }); await put("site_visits", { site_id: w.site, page_id });
}
async function club(w) {
  await enter(w.O); w.club = await val("select id from horsegpt.group_create('Sample riders club', 'club', null, 'open')");
  const group_id = w.club, today = "2026-12-26"; await db.query("select horsegpt.club_office_save($1, 'fourh', 'Sample', 'Sample', '2026-09-01', '2027-08-31')", [group_id]);
  await enter(w.P); await db.query("select horsegpt.guardian_add_child('Jamie', 'Doe', $1::date, 'v1')", [birthDate(KID_AGE)]); const child_id = await val("select child_id from horsegpt.my_children()");
  w.kid = await put("club_riders", { group_id, child_id, guardian_id: w.P, first_name: "Jamie", status: "in" }); w.rider = await put("club_riders", { group_id, member_id: w.M, first_name: "Sample", status: "in" }); const teen = await put("club_riders", { group_id, member_id: w.T, first_name: "Sample", status: "in" });
  const meeting_id = await put("club_meetings", { group_id, title: "First meeting", starts_at: "2026-12-26T18:00:00Z", created_by: w.S }), camp_id = await put("club_camps", { group_id, title: "Camp", from_on: "2099-06-01", to_on: "2099-06-05", places: 1, status: "open", created_by: w.S });
  for (const [rider_id, who, status] of [[w.kid, w.P, "in"], [w.rider, w.M, "waiting"], [teen, w.P, "waiting"]]) {
    const project_id = await put("club_projects", { group_id, rider_id, kind: "horse", title: "My horse year", animal_id: w.mare, from_on: today, to_on: "2027-08-31", signed_by: w.S });
    await put("club_entries", { group_id, rider_id, project_id, kind: "done", day: today, what: "Brushed", checked_by: w.S, created_by: who });
    await put("club_marks", { meeting_id, rider_id }); await put("club_dues", { group_id, rider_id, what: "Dues", amount_cents: 2500, due_on: today }); await put("club_camp_riders", { camp_id, rider_id, status, asked_by: who });
    await put("club_health", { rider_id, call_first: "Sample Parent", filled_by: who }); await put("club_pickups", { rider_id, name: "Sample Aunt", added_by: who }); await put("club_officers", { group_id, rider_id, title: "Reporter" });
  }
  await put("club_officers", { group_id, member_id: w.S, title: "Leader" }); await put("club_updates", { group_id, camp_id, body: "Bring boots", written_by: w.S });
}
async function posts(w) {
  w.talk = await group(w.O, { people: [w.M, w.S] });
  w.post = await write(w.O); w.other = await write(w.S); const said = await write(w.M, { audience: "group", ref: w.talk });
  for (const [post_id, sound_of] of [[w.post, w.other], [w.other, w.post], [said, w.post]]) { await asOwner(); await db.query("insert into horsegpt.post_extras (post_id, sound_of, beside, beside_how, paid_with, paid_with_page) values ($1, $2, $2, 'side', 'Sample Tack', $3) on conflict (post_id) do update set sound_of = $2, beside = $2, beside_how = 'side', paid_with = 'Sample Tack', paid_with_page = $3", [post_id, sound_of, w.shop]); }
  w.folder = await put("post_sets", { owner_id: w.O, kind: "folder", name: "Sample folder" }); const show = await put("post_sets", { owner_id: w.S, kind: "podcast", name: "Sample podcast" });
  for (const set_id of [w.folder, show]) { for (const post_id of [w.post, w.other]) await put("post_set_items", { set_id, post_id, added_by: w.M }); await put("post_set_people", { set_id, user_id: w.M, said: "yes" }); }
  for (const [post_id, user_id, part] of [[w.post, w.M, "coauthor"], [w.other, w.O, "moderator"]]) await put("post_people", { post_id, user_id, part, said: "yes" });
  await put("friend_asks", { from_id: w.S, to_id: w.T });
  for (const [post_id, author, voter] of [[w.post, w.M, w.S], [w.other, w.O, w.M]]) { const note_id = await put("post_notes", { post_id, author, body: "Sample note" }); await put("post_note_votes", { note_id, user_id: voter, helpful: true }); await put("post_boosts", { post_id, user_id: voter }); }
  await put("post_lives", { post_id: w.post });
  await put("social_links", { owner_id: w.S, profile_id: w.page, label: "Sample", url: "https://example.test" }); await put("social_days", { user_id: w.O, seconds: 60 });
}

/** The same shuffle every time for one number, so a failure can be run again. */
function shuffled(list, seed) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; const j = seed % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
let follow;
async function setOrder(n) {
  follow ??= await rows("select oid::int, tgname from pg_trigger where tgisinternal and tgname like 'RI_ConstraintTrigger_a%' order by tgname");
  const names = shuffled(follow.map((_, i) => `RI_ConstraintTrigger_a_0${String(100000 + i)}`), n + 1); // the leading 0 keeps them apart from every real name
  await db.query("update pg_trigger t set tgname = x.name from unnest($1::int[], $2::text[]) x(id, name) where t.oid = x.id::oid", [follow.map((f) => f.oid), names]);
  await db.query("update pg_class set relhastriggers = relhastriggers where relhastriggers"); // makes this connection read the new order
}
await db.query("begin");
const w = await world();
await asOwner(); await db.query("commit");

/** Every removal, by name. They are all tried first, order by order, because setting an order is slow; then each one is reported. */
const removals = [];
const everyOrder = (name, remove) => removals.push({ name, remove, stopped: [] });
/** Runs every removal in every order, each from the same full world, and says which order and which rule stopped it. */
async function tryAll() {
  await db.query("begin"); await asOwner();
  for (let n = 0; n < ORDERS; n++) {
    await db.query("savepoint one_order"); await setOrder(n);
    for (const r of removals) {
      await db.query("savepoint one_removal");
      try { await r.remove(); await db.query("set constraints all immediate"); }
      catch (e) { r.stopped.push(`order ${n}: ${e.message} (${e.table ?? ""} ${(e.where ?? "").split("\n")[0].slice(0, 90)})`); }
      await db.query("rollback to savepoint one_removal"); await asOwner();
    }
    await db.query("rollback to savepoint one_order");
  }
  await db.query("rollback");
}
const gone = async (table, column, id) => same(await count(`select count(*) from ${table} where ${column} = $1`, [id]), 0, `${table} still there`);

await check("there is a line in every table the three apps added that names somebody or something", async () => {
  await asOwner();
  // The one table that can stay empty here holds a kept price, not a person or a thing.
  const dir = new URL("../migrations/", import.meta.url), tables = readdirSync(dir).filter((f) => f >= "20261227000000" && f < "20261227100000")
    .flatMap((f) => [...readFileSync(new URL(f, dir), "utf8").matchAll(/create table (?:if not exists )?(horsegpt\w*\.\w+)/g)].map((m) => m[1]));
  const empty = [];
  for (const t of tables) if (!(await count(`select count(*) from ${t}`))) empty.push(t);
  same([tables.length > 40, empty], [true, []], "tables looked at, and those with no line");
});

for (const [what, table, key] of [["a horse with papers, a vet and a record book", "animals", "mare"], ["a horse that was sold with a parent's yes", "animals", "colt"], ["a horse whose sale still waits", "animals", "gift"], ["the business page", "profiles", "page"],
  ["a customer's page named on posts", "profiles", "shop"], ["the club", "groups", "club"], ["an ordinary group with posts", "groups", "talk"], ["a post others built on", "posts", "post"], ["a shared folder", "post_sets", "folder"], ["the website", "yallsify_sites", "site"],
  ["an offer", "page_offers", "offer"], ["a client horse in ProDesk", "pro_horses", "patient"], ["a visit", "pro_visits", "visit"], ["somebody on the contact list", "crm_people", "client"], ["a child in the club", "club_riders", "kid"]])
  everyOrder(`${what} can be taken away, in every order`, async () => { await db.query(`delete from horsegpt.${table} where id = $1`, [w[key]]); await gone(`horsegpt.${table}`, "id", w[key]); });

for (const [what, key] of [["the page's and club's owner", "O"], ["the one who typed most of it", "S"], ["the customer", "M"], ["the parent", "P"], ["the teen", "T"]]) {
  everyOrder(`${what}: their account can be taken away, in every order`, async () => { await db.query("delete from auth.users where id = $1", [w[key]]); await gone("auth.users", "id", w[key]); });
  everyOrder(`${what}: the closed-account job takes them away, in every order`, async () => {
    await db.query("update horsegpt.system_settings set value = 'true'::jsonb where key = 'delete_closed_accounts'");
    await db.query("select set_config('horsegpt.allow_status_change', 'on', true)");
    await db.query("update horsegpt.accounts set status = 'closed', closed_at = now() - interval '91 days', reactivate_until = now() - interval '1 day' where user_id = $1", [w[key]]);
    same(await count("select horsegpt.service_purge_closed_accounts()"), 1, "accounts taken away");
    await gone("auth.users", "id", w[key]);
  });
}

everyOrder("when the one who typed it leaves, the page keeps its drug log and visits, with no name on them", async () => {
  await db.query("delete from auth.users where id = $1", [w.S]);
  same(await rows("select item, qty::int, left_after::int, by_user from horsegpt.pro_stock_moves where visit_id = $1", [w.visit]), [{ item: "Sedative", qty: 1, left_after: 4, by_user: null }], "the drug log");
  same(await rows("select created_by from horsegpt.pro_visits where id = $1", [w.visit]), [{ created_by: null }], "the visit");
});

await tryAll();
for (const { name, stopped } of removals) await check(name, async () => same(stopped.length, 0, `orders of ${ORDERS} that were stopped. ${stopped[0]}`));
await finish();
