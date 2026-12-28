// The business and club apps in two shared functions: My data and putting two copies of a horse together (20261227060900). Made-up people.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_business_joined.mjs
import { readdirSync, readFileSync } from "node:fs";
import { asOwner, check, db, finish } from "./harness/rls-harness.mjs";
import { birthDate, member, page } from "./harness/profiles_social-helpers.mjs";
import { enter, same, val } from "./harness/social-helpers.mjs";

const rows = async (sql, args = []) => (await db.query(sql, args)).rows;
const mine = async (who) => { await enter(who); return val("select horsegpt.my_data_export()"); };
const KID_AGE = 9;

await check("every table these apps added is in the download", async () => {
  await asOwner();
  const text = await val("select prosrc from pg_proc where oid = 'horsegpt.business_my_data()'::regprocedure"), dir = new URL("../migrations/", import.meta.url);
  const tables = readdirSync(dir).filter((f) => /_horsegpt_(business_studio|crm|prodesk|clubs|sites)\.sql$/.test(f))
    .flatMap((f) => [...readFileSync(new URL(f, dir), "utf8").matchAll(/create table if not exists horsegpt\.(\w+)/g)].map((m) => m[1]));
  same(tables.length > 25, true, "looked at them all"); same(tables.filter((t) => !new RegExp(`\\b${t}\\b`).test(text)), [], "left out");
});

await check("a page's owner downloads their lists, a customer only their own part, a stranger nothing", async () => {
  await asOwner(); const [owner, buyer, stranger] = [await member(), await member(), await member()], pg = await page(owner, "business", "members");
  await enter(owner);
  await db.query("select horsegpt.pro_desk_save($1, 'vet', null, null)", [pg]); await db.query("select horsegpt.pro_horse_save($1, null, $2)", [pg, { name: "Sample Horse" }]);
  await asOwner();
  await db.query("insert into horsegpt.crm_people (page_id, member_id, about) values ($1, $2, 'Pays late')", [pg, buyer]);
  await db.query("insert into horsegpt.business_ai_questions (business_id, user_id, question, answer, answered_by) values ($1, $2, 'Open on Sunday?', 'Yes', $3)", [pg, buyer, owner]);
  const o = await mine(owner), b = await mine(buyer), s = await mine(stranger);
  same([o.pro_horses.length, o.contact_list.length, o.contact_list[0].about, "member_id" in o.contact_list[0], !!o.contact_list[0].name], [1, 1, "Pays late", false, true], "the owner's lists, a member by the name shown to them");
  await asOwner(); const teen = await member({ first_name: "Sample", last_name: "Surname", is_18_plus: false, birth_date: birthDate(15) }); await db.query("insert into horsegpt.crm_people (page_id, member_id) values ($1, $2)", [pg, teen]);
  same(JSON.stringify((await mine(owner)).contact_list).includes("Surname"), false, "a rider under 18 goes by the short name others see");
  same([b.questions_i_asked.length, "answered_by" in b.questions_i_asked[0], b.contact_list.length, b.pro_horses.length], [1, false, 0, 0], "the customer never gets what the page wrote about them");
  for (const k of ["pro_horses", "contact_list", "questions_i_asked", "club_riders", "websites", "website_messages"]) same(s[k], [], k);
});

await check("a child's club records are in their own parent's download and in no leader's or other family's", async () => {
  await asOwner(); const [mom, other, lead] = [await member(), await member(), await member()];
  await enter(mom); await db.query("select * from horsegpt.guardian_add_child('Jamie', 'Doe', $1::date, 'v1')", [birthDate(KID_AGE)]); const child = await val("select child_id from horsegpt.my_children()");
  await enter(lead); const g = (await rows("select * from horsegpt.group_create('Sample riders club', 'club', null, 'open')"))[0].id; await db.query("select horsegpt.club_office_save($1, 'fourh', 'Sample', 'Sample', current_date - 100, current_date + 200)", [g]);
  for (const p of [mom, other]) { await enter(p); await db.query("select horsegpt.group_join($1)", [g]); }
  await enter(mom); const rider = await val("select horsegpt.club_rider_join($1, $2)", [g, child]); await enter(lead); await db.query("select horsegpt.club_rider_set($1, 'in')", [rider]);
  await enter(mom); await db.query("select horsegpt.club_health_save($1, $2)", [rider, { allergies: "Bees", call_first: "Sample Parent 555 010 0100" }]); await db.query("select horsegpt.club_pickup_set($1, 'Sample Aunt', 'Aunt', '555 010 0101')", [rider]);
  const m = await mine(mom); same([m.club_riders.length, m.club_health_forms[0].allergies, m.club_pickup_people.length], [1, "Bees", 1], "the parent's");
  same((await mine(lead)).club_offices.length, 1, "the leader keeps the office");
  for (const who of [other, lead]) { const x = await mine(who); for (const k of ["club_riders", "club_health_forms", "club_pickup_people", "club_dues", "club_record_books"]) same(x[k], [], k); }
});

await check("two copies of a horse put together take the professional's horse, the record book and the owner's answer along, and give them back", async () => {
  await asOwner(); const [owner, vet] = [await member(), await member()], pg = await page(vet, "business", "members"); await enter(owner);
  const [kept, copy] = [await val("insert into horsegpt.animals (name) values ('Sample Mare') returning id"), await val("insert into horsegpt.animals (name) values ('Sample Mare') returning id")];
  const g = (await rows("select * from horsegpt.group_create('Sample riders club', 'club', null, 'open')"))[0].id; await db.query("select horsegpt.club_office_save($1, 'fourh', 'Sample', 'Sample', current_date - 100, current_date + 200)", [g]);
  const rider = await val("select horsegpt.club_rider_join($1)", [g]); await db.query("select horsegpt.club_project_save($1, null, $2)", [rider, { kind: "horse", title: "My horse year", animal_id: copy }]);
  await asOwner(); await db.query("insert into horsegpt.pro_horses (page_id, animal_id, name) values ($1, $2, 'Sample Mare')", [pg, copy]); await db.query("insert into horsegpt.pro_consents (page_id, animal_id, owner_id, answer) values ($1, $2, $3, 'yes')", [pg, copy, owner]);
  const where = async () => { await asOwner(); return [await val("select animal_id from horsegpt.pro_horses where page_id = $1", [pg]), await val("select animal_id from horsegpt.club_projects where rider_id = $1", [rider]), await val("select animal_id from horsegpt.pro_consents where page_id = $1", [pg])]; };
  same(await where(), [copy, copy, copy], "before");
  await enter(owner); const merge = await val("select horsegpt.horse_merge($1, $2)", [kept, copy]); same(await where(), [kept, kept, kept], "together");
  await enter(owner); await db.query("select horsegpt.horse_unmerge($1)", [merge?.id ?? merge]); same(await where(), [copy, copy, copy], "apart again");
});

await finish();
