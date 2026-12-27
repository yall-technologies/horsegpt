// AcreBook: land and its dates and photos are for the farm's team, rent and values only for people who handle its money.
import { finish } from "./harness/rls-harness.mjs";
import { add, as, asOwner, assert, check, db, farmPeople, one, ownRules, refused, rows, signedIn, tableRules } from "./harness/land-helpers.mjs";

const parcel = (p, farm) => one("insert into horsegpt.acrebook_parcels (owner_id, parcel_label, kind, farm_id) values (auth.uid(), 'Test place', 'ranch', $1) returning *", [farm]);
const onLand = (table, values) => async (p, farm) => add(table, { parcel_id: (await parcel(p, farm)).id, ...values });
const lease = onLand("acrebook_leases", { other_name: "Test Renter", starts_on: "2026-01-01", rent_cents: 120000 });
const rent = async (p, farm) => { const l = await lease(p, farm); return add("acrebook_rents", { lease_id: l.id, parcel_id: l.parcel_id, label: "Test rent", due_on: "2027-01-01", amount_cents: 120000 }); };
const date = onLand("acrebook_dates", { title: "Test tax", due_on: "2027-01-31" });
const costly = onLand("acrebook_dates", { title: "Test tax bill", due_on: "2027-01-31", amount_cents: 5000 });
const value = onLand("acrebook_values", { label: "Test sale", valued_on: "2026-05-01", amount_cents: 100, acres: 1 });
const photo = async (p, farm) => { const l = await parcel(p, farm); return one("insert into horsegpt.acrebook_photos (parcel_id, file_path) values ($1, auth.uid() || '/land/x.jpg') returning *", [l.id]); };
const money = { sees: ["owner", "money"], edits: ["owner", "money"] };

await tableRules("acrebook_parcels", { make: parcel, change: ["notes", "Dry"], removes: ["owner"] });
await tableRules("acrebook_leases", { make: lease, change: ["terms", "No dogs"], ...money });
await tableRules("acrebook_rents", { make: rent, change: ["note", "Check 12"], ...money });
await tableRules("acrebook_dates", { make: date, change: ["notes", "Mail it"] });
await tableRules("acrebook_dates", { make: costly, change: ["notes", "Mail it"], ...money });
await tableRules("acrebook_values", { make: value, change: ["notes", "Sold fast"], ...money });
await tableRules("acrebook_photos", { make: photo, change: ["caption", "North gate"] });
await ownRules("acrebook_parcels", parcel);

await check("an editor without money rights can't put an amount on a date or read a lease through its functions", async () => {
  const p = await farmPeople(); await signedIn(p.owner);
  const d = await date(p, p.farm), l = await lease(p, p.farm);
  await signedIn(p.editor);
  await refused("update horsegpt.acrebook_dates set amount_cents = 1 where id = $1", [d.id], /row-level security/);
  await refused("select horsegpt.acre_rent_schedule($1)", [l.id], /HG_NOT_FOUND/);
  await as("anon", null); await refused("select horsegpt.acre_date_done($1)", [d.id], /permission denied/);
  await refused("select horsegpt.acre_rent_schedule($1)", [l.id], /permission denied/);
});

await check("rent can't be written on another piece of land than its lease, and a photo has to be in the member's own folder", async () => {
  const p = await farmPeople(); await signedIn(p.owner);
  const l = await lease(p, null), other = await parcel(p, null);
  await refused("insert into horsegpt.acrebook_rents (lease_id, parcel_id, label, due_on, amount_cents) values ($1, $2, 'x', '2027-01-01', 1)", [l.id, other.id], /row-level security/);
  await refused("insert into horsegpt.acrebook_photos (parcel_id, file_path) values ($1, $2)", [other.id, `${p.stranger}/land/x.jpg`], /own_folder/);
});

await check("a date that is taken care of moves to next year when it comes every year, however late, and closes when it doesn't", async () => {
  const p = await farmPeople(); await signedIn(p.owner);
  const land = await parcel(p, p.farm);
  const every = await one("insert into horsegpt.acrebook_dates (parcel_id, title, due_on, every_year) values ($1, 'Tax', current_date - 400, true) returning *", [land.id]);
  const early = await one("insert into horsegpt.acrebook_dates (parcel_id, title, due_on, every_year) values ($1, 'Early', current_date + 20, true) returning *", [land.id]);
  const once = await add("acrebook_dates", { parcel_id: land.id, title: "Once", due_on: "2026-01-31" });
  await signedIn(p.viewer); await refused("select horsegpt.acre_date_done($1)", [every.id], /HG_NOT_FOUND/);
  await signedIn(p.stranger); await refused("select horsegpt.acre_date_done($1)", [every.id], /HG_NOT_FOUND/);
  await signedIn(p.editor);
  const next = await one("select horsegpt.acre_date_done($1) as d", [every.id]);
  assert(next.d > new Date(), `next is ${next.d}`);
  assert((await one("select due_on > current_date and due_on <= current_date + 366 and done_at is null and last_done_on = (now() at time zone tz)::date as ok from horsegpt.acrebook_dates where id = $1", [every.id])).ok, "a late yearly date");
  await one("select horsegpt.acre_date_done($1)", [early.id]);
  assert((await one("select due_on > current_date + 366 as ok from horsegpt.acrebook_dates where id = $1", [early.id])).ok, "one done early should skip this year's day");
  assert((await one("select horsegpt.acre_date_done($1) as d", [once.id])).d === null, "a one-time date has no next");
  await refused("select horsegpt.acre_date_done($1)", [once.id], /HG_NOT_FOUND/);
});

await check("a lease writes its rent dates once, tops them up, follows a change, and keeps what was paid", async () => {
  const p = await farmPeople(); await signedIn(p.owner);
  const land = await parcel(p, p.farm);
  const l = await one("insert into horsegpt.acrebook_leases (parcel_id, other_name, starts_on, rent_cents, rent_every, rent_basis, units) values ($1, 'Test Renter', current_date, 1500, 'month', 'acre', 40) returning *", [land.id]);
  const plan = async () => (await one("select horsegpt.acre_rent_schedule($1) as n", [l.id])).n;
  const count = () => rows("select 1 from horsegpt.acrebook_rents where lease_id = $1", [l.id]);
  assert(await plan() === 12, "twelve ahead"); assert(await plan() === 12, "again"); assert(await count() === 12, "written twice");
  assert(await rows("select 1 from horsegpt.acrebook_rents where lease_id = $1 and amount_cents = 60000", [l.id]) === 12, "40 acres at $15");
  assert(await rows("select 1 from horsegpt.calendar_events where source_table = 'acrebook_rents' and status = 'open'") === 12, "not on the calendar");
  await signedIn(p.viewer); assert(await rows("select 1 from horsegpt.calendar_events where source_table = 'acrebook_rents'") === 0, "a helper with no money rights sees rent on the calendar");
  await signedIn(p.owner);
  await db.query("update horsegpt.acrebook_rents set paid_on = current_date, paid_cents = 60000 where lease_id = $1 and due_on = (select min(due_on) from horsegpt.acrebook_rents where lease_id = $1)", [l.id]);
  await db.query("update horsegpt.acrebook_leases set rent_cents = 2000 where id = $1", [l.id]); await plan();
  assert(await rows("select 1 from horsegpt.acrebook_rents where lease_id = $1 and amount_cents = 80000 and paid_on is null", [l.id]) === 11, "the new price");
  assert(await rows("select 1 from horsegpt.acrebook_rents where lease_id = $1 and amount_cents = 60000 and paid_on is not null", [l.id]) === 1, "what was paid changed");
  await db.query("update horsegpt.acrebook_leases set status = 'ended' where id = $1", [l.id]); await plan();
  assert(await count() === 1, "rent left after the lease ended");
});

await check("ticking the calendar item pays the rent, and moves a yearly date on", async () => {
  const p = await farmPeople(); await signedIn(p.owner);
  const r = await rent(p, p.farm), land = await parcel(p, p.farm);
  const d = await add("acrebook_dates", { parcel_id: land.id, title: "Tax", due_on: "2026-01-31", every_year: true });
  await asOwner(); await db.query("update horsegpt.calendar_events set status = 'done', done_by = $2 where source_id = any($1)", [[r.id, d.id], p.owner]);
  const paid = await one("select paid_on, paid_cents, amount_cents from horsegpt.acrebook_rents where id = $1", [r.id]);
  assert(paid.paid_on !== null && paid.paid_cents === paid.amount_cents, JSON.stringify(paid));
  assert((await one("select due_on > current_date as ok from horsegpt.acrebook_dates where id = $1", [d.id])).ok, "the date didn't move");
  assert(await rows("select 1 from horsegpt.calendar_events where source_id = $1 and status = 'open'", [d.id]) === 1, "next year's date isn't on the calendar");
});

await check("deleting land takes its leases, rent and dates, and keeps a hay field that was on it", async () => {
  const p = await farmPeople(); await signedIn(p.owner);
  const r = await rent(p, null), f = await add("hayfield_fields", { name: "Test field", parcel_id: r.parcel_id });
  await db.query("delete from horsegpt.acrebook_parcels where id = $1", [r.parcel_id]);
  assert(await rows("select 1 from horsegpt.acrebook_rents") === 0 && await rows("select 1 from horsegpt.acrebook_leases") === 0, "left behind");
  assert(await rows("select 1 from horsegpt.calendar_events where source_id = $1 and status = 'open'", [r.id]) === 0, "still on the calendar");
  assert(await rows("select 1 from horsegpt.hayfield_fields where id = $1 and parcel_id is null", [f.id]) === 1, "the field went too");
});
await finish();
