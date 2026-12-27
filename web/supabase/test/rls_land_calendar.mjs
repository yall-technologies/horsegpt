// Ticking a calendar item off in the land and ranch apps: anyone can make an item that names someone else's record, so the record changes only for a member who may change it on its own page.
import { finish } from "./harness/rls-harness.mjs";
import { birthDate, linkParent } from "./harness/profiles_social-helpers.mjs";
import { add, asOwner, assert, check, db, farmPeople, member, one, rows, signedIn } from "./harness/land-helpers.mjs";

/** Someone makes their own item naming the record, ticks it off, and the record is read back. */
async function tick(who, table, id) {
  await signedIn(who);
  await db.query("insert into horsegpt.calendar_events (created_by, title, area_code, kind, starts_at, tz, source_table, source_id) values ($1, 'Test made up', 'money', 'due', now(), 'America/Chicago', $2, $3)", [who, table, id]);
  assert(await rows("update horsegpt.calendar_events set status = 'done' where source_id = $1 and created_by = $2 and title = 'Test made up' and status = 'open'", [id, who]) === 1, "the made-up item wasn't ticked");
}
/** The same question for every kind of record: these people can't change it that way, and this one can. */
function only(name, { table, make, read, no, yes }) {
  return check(`${name}: a made-up calendar item changes it only for someone who may change it on its page`, async () => {
    const p = await farmPeople(); await signedIn(p.owner);
    const row = await make(p), now = async () => { await asOwner(); return JSON.stringify(await one(read, [row.id])); }, before = await now();
    for (const who of no) { await tick(p[who], table, row.id); assert(await now() === before, `${who} changed it: ${await now()}`); }
    await tick(p[yes], table, row.id); assert(await now() !== before, `${yes} couldn't change it`);
  });
}
const land = (p) => one("insert into horsegpt.acrebook_parcels (owner_id, parcel_label, kind, farm_id) values (auth.uid(), 'Test place', 'ranch', $1) returning *", [p.farm]);
const lease = async (p) => add("acrebook_leases", { parcel_id: (await land(p)).id, other_name: "Test Renter", starts_on: "2026-01-01", rent_cents: 120000, renew_by: "2027-01-01" });
const rent = async (p) => { const l = await lease(p); return add("acrebook_rents", { lease_id: l.id, parcel_id: l.parcel_id, label: "Test rent", due_on: "2027-01-01", amount_cents: 120000 }); };
const date = (more) => async (p) => add("acrebook_dates", { parcel_id: (await land(p)).id, title: "Test tax", due_on: "2027-01-31", ...more });
const field = (p) => add("hayfield_fields", { name: "Test field", farm_id: p.farm });
const outside = ["stranger", "client", "viewer"], noMoney = [...outside, "editor"];

await only("AcreBook rent", { table: "acrebook_rents", make: rent, read: "select paid_on, paid_cents from horsegpt.acrebook_rents where id = $1", no: noMoney, yes: "money" });
await only("AcreBook lease renewal", { table: "acrebook_leases", make: lease, read: "select renew_done_at from horsegpt.acrebook_leases where id = $1", no: noMoney, yes: "money" });
await only("AcreBook date", { table: "acrebook_dates", make: date({}), read: "select done_at, due_on from horsegpt.acrebook_dates where id = $1", no: outside, yes: "editor" });
await only("AcreBook date with an amount", { table: "acrebook_dates", make: date({ amount_cents: 5000 }), read: "select done_at, due_on from horsegpt.acrebook_dates where id = $1", no: noMoney, yes: "money" });
await only("HayField job", { table: "hayfield_jobs", make: async (p) => add("hayfield_jobs", { field_id: (await field(p)).id, title: "Test job", planned_on: "2027-04-01" }), read: "select done_on from horsegpt.hayfield_jobs where id = $1", no: outside, yes: "editor" });
await only("HayField water turn", { table: "hayfield_waters", make: (p) => add("hayfield_waters", { name: "Turn", next_turn_on: "2026-05-01", turn_every_days: 10, turn_hours: 6, farm_id: p.farm }),
  read: "select next_turn_on, (select count(*) from horsegpt.hayfield_water_logs l where l.water_id = w.id) as logs from horsegpt.hayfield_waters w where id = $1", no: outside, yes: "editor" });
await only("SafeHaven check-in", { table: "safehaven_cases", make: (p) => add("safehaven_cases", { owner_id: p.owner, title: "Test Penny", horse_name: "Test Penny", farm_id: p.farm, next_check_on: "2027-01-05" }),
  read: "select check_done_at from horsegpt.safehaven_cases where id = $1", no: outside, yes: "editor" });
await only("SafeHaven board", { table: "safehaven_retirees", make: (p) => add("safehaven_retirees", { horse_name: "Test Duke", farm_id: p.farm, next_board_on: "2027-01-31", board_day: 31 }),
  read: "select next_board_on from horsegpt.safehaven_retirees where id = $1", no: outside, yes: "editor" });
await only("BarnPets care", { table: "barnpets_care", make: async (p) => add("barnpets_care", { pet_id: (await add("barnpets_animals", { owner_id: p.owner, name: "Test dog", pet_kind: "Dog", visibility: "private", farm_id: p.farm })).id, title: "Heartworm pill", next_due_on: "2026-01-02", every_days: 30 }),
  read: "select c.done_on, c.closed_at, (select count(*) from horsegpt.barnpets_care x where x.pet_id = c.pet_id) as n from horsegpt.barnpets_care c where id = $1", no: ["stranger", "client"], yes: "editor" });

await check("BarnPets: a next care day written from the calendar names who ticked it, whatever name the item carries", async () => {
  const p = await farmPeople(); await signedIn(p.owner);
  const pet = await add("barnpets_animals", { owner_id: p.owner, name: "Test dog", pet_kind: "Dog", visibility: "private" }), c = await add("barnpets_care", { pet_id: pet.id, title: "Pill", next_due_on: "2026-01-02", every_days: 30 });
  await db.query("update horsegpt.calendar_events set status = 'done', done_by = $2 where source_id = $1 and status = 'open'", [c.id, p.stranger]);
  await asOwner(); const by = (await db.query("select logged_by from horsegpt.barnpets_care where pet_id = $1", [pet.id])).rows.map((r) => r.logged_by); assert(by.length > 1 && !by.includes(p.stranger), JSON.stringify(by));
});

await check("Homestead: a child can't pay a bill or finish someone else's chore through a made-up item, and an adult can", async () => {
  await asOwner(); const owner = await member(), stranger = await member(), teen = await member({ is_18_plus: false, birth_date: birthDate(15) }); await linkParent(owner, teen);
  await signedIn(owner); const { id: place } = await one("insert into horsegpt.homestead_places (owner_id, place_label) values ($1, 'Test house') returning id", [owner]);
  await asOwner(); const { id: kid } = await one("insert into horsegpt.homestead_people (owner_id, place_id, user_id, name, role, status) values ($1, $2, $3, 'Test teen', 'kid', 'in') returning id", [owner, place, teen]);
  await signedIn(owner); const { id: me } = await one("select id from horsegpt.homestead_people where place_id = $1 and user_id = $2", [place, owner]);
  const bill = await add("homestead_dates", { place_id: place, kind: "bill", title: "Test power", due_on: "2027-01-05" }), mine = await add("homestead_chores", { place_id: place, person_id: me, title: "Test mine", due_on: "2027-01-05" }), theirs = await add("homestead_chores", { place_id: place, person_id: kid, title: "Test theirs", due_on: "2027-01-05" });
  const done = async (t, id) => { await asOwner(); return (await one(`select ${t === "homestead_chores" ? "coalesce(done_at, closed_at)" : "done_at"} is not null as d from horsegpt.${t} where id = $1`, [id])).d; };
  for (const who of [stranger, teen]) for (const [t, r] of [["homestead_dates", bill], ["homestead_chores", mine]]) { await tick(who, t, r.id); assert(!await done(t, r.id), `${who === teen ? "the child" : "a stranger"} finished ${r.title}`); }
  await tick(stranger, "homestead_chores", theirs.id); assert(!await done("homestead_chores", theirs.id), "a stranger finished the child's chore");
  await tick(teen, "homestead_chores", theirs.id); assert(await done("homestead_chores", theirs.id), "the child couldn't finish their own");
  await tick(owner, "homestead_dates", bill.id); assert(await done("homestead_dates", bill.id), "the adult couldn't pay it");
});

await check("a made-up item is never filled in with the record's words when the record changes", async () => {
  const p = await farmPeople(); await signedIn(p.owner); const r = await rent(p); await db.query("delete from horsegpt.calendar_events where source_id = $1", [r.id]);
  await signedIn(p.stranger); await db.query("insert into horsegpt.calendar_events (created_by, title, area_code, kind, starts_at, tz, source_table, source_id) values ($1, 'Test made up', 'money', 'due', now(), 'America/Chicago', 'acrebook_rents', $2)", [p.stranger, r.id]);
  await signedIn(p.owner); await db.query("update horsegpt.acrebook_rents set label = 'Private words' where id = $1", [r.id]);
  await signedIn(p.stranger); assert((await one("select title from horsegpt.calendar_events where source_id = $1", [r.id])).title === "Test made up", "the stranger reads the record's words");
});
await finish();
