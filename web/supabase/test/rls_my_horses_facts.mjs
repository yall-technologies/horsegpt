// My Horses E4 / W8 (20261219143000_horsegpt_my_horses_facts.sql): facts with sources. The AI and an unconfirmed
// paper read only propose (ST-051, ST-052); a registry value never replaces what a person typed (ST-038); two
// registries that disagree are both kept and the field doesn't lock (ST-039); a locked field refuses direct changes
// and takes a fix request; typed parents become pedigree rows, match, or get an unclaimed page that can be claimed.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_my_horses_facts.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember, admin as newAdmin } from "./harness/profiles_social-helpers.mjs";

const member = async () => { await asOwner(); return newMember(); };
async function horse(owner, cols = {}) {
  await as("authenticated", owner);
  const keys = ["name", ...Object.keys(cols)];
  const vals = ["Test Fact Horse", ...Object.values(cols)];
  return (await one(`insert into horsegpt.animals (${keys.join(", ")}) values (${keys.map((_, i) => `$${i + 1}`).join(", ")}) returning id`, vals)).id;
}
const offer = (h, f, v, s, confirmed = false) => one(`select horsegpt.fact_offer($1, $2, $3, $4, 'test', $5) j`, [h, f, v, s, confirmed]).then((r) => r.j);
const val = async (h, f) => { await asOwner(); return (await one(`select to_jsonb(a) ->> $2 v from horsegpt.animals a where a.id = $1`, [h, f])).v; };

await check("the AI and an unread paper only propose; nothing saves until a person taps Use this (ST-051, ST-052)", async () => {
  const [a, x] = [await member(), await member()];
  const h = await horse(a);
  await as("authenticated", a);
  await mustFail(`select horsegpt.fact_offer($1, 'owner_id', $2, 'ai')`, [h, x], /HG_BAD_FACT/);
  const r = await offer(h, "registry_ref", "1234567", "paper");
  assert(r.state === "suggested" && (await val(h, "registry_ref")) === null, JSON.stringify(r));
  await as("authenticated", x);
  await mustFail(`select horsegpt.fact_pick($1, true)`, [r.fact], /HG_NOT_EDITOR/);
  await as("authenticated", a);
  assert((await one(`select horsegpt.fact_pick($1, true) s`, [r.fact])).s === "shown", "use this failed");
  assert((await val(h, "registry_ref")) === "1234567", "not written");
  await asOwner();
  assert((await one(`select count(*)::int n from horsegpt.horse_revisions where animal_id = $1 and field = 'registry_ref' and source = 'upload'`, [h])).n === 1, "no history with source");
});

await check("a registry date never replaces the member's; both shown (ST-038); it fills an empty field and locks it", async () => {
  const a = await member();
  const h = await horse(a, { foal_year: 2019 });
  await asOwner();
  assert((await offer(h, "foal_year", "2018", "registry")).state === "conflict", "registry replaced the member's year");
  assert((await val(h, "foal_year")) === "2019", "member value changed");
  assert((await offer(h, "color", "Sorrel", "registry")).state === "shown", "empty field not filled");
  await as("authenticated", a);
  const seen = await one(`select foal_year, unclaimed_since from horsegpt.animals where id = $1`, [h]);
  assert(seen && seen.foal_year === 2019, "the owner can't read the facts panel's columns");
  await mustFail(`update horsegpt.animals set color = 'Bay' where id = $1`, [h], /HG_LOCKED/);
  await mustFail(`select horsegpt.fact_offer($1, 'color', 'Bay', 'member')`, [h], /HG_LOCKED/);
  await mustFail(`select horsegpt.fact_offer($1, 'color', 'Bay', 'registry')`, [h], /HG_STAFF_ONLY/);
});

await check("two registries disagree on the dam: both kept, no lock until staff settle a fix request (ST-039)", async () => {
  const [a, boss] = [await member(), await (async () => { await asOwner(); return newAdmin(); })()];
  const h = await horse(a);
  await asOwner();
  assert((await offer(h, "dam", "Test Dam One", "registry")).state === "shown", "first registry not shown");
  assert((await offer(h, "dam", "Test Dam Two", "registry")).state === "conflict", "second registry not kept");
  assert((await one(`select count(*)::int n from horsegpt.horse_field_locks where animal_id = $1 and field = 'dam'`, [h])).n === 0, "still locked");
  await as("authenticated", a);
  const fix = (await one(`select horsegpt.horse_fix_request($1, 'dam', 'Test Dam Two', 'Papers attached') id`, [h])).id;
  await mustFail(`select horsegpt.horse_fix_settle($1, true)`, [fix], /Admins only/);
  await as("authenticated", boss);
  assert((await one(`select horsegpt.horse_fix_settle($1, true, 'checked') s`, [fix])).s === "done", "not settled");
  assert((await val(h, "dam")) === "Test Dam Two", "fix not written");
  assert((await one(`select source from horsegpt.horse_field_locks where animal_id = $1 and field = 'dam'`, [h])).source === "admin", "not locked by admin");
});

await check("typed sire becomes a pedigree row; the matcher offers a male horse old enough; Yes links it", async () => {
  const a = await member();
  const sire = await horse(a, { sex: "stallion", foal_year: 2008 });
  await asOwner();
  await db.query(`update horsegpt.animals set name = 'Test Sire Brightstar' where id = $1`, [sire]);
  const young = await horse(a, { sex: "stallion", foal_year: 2019 });
  await asOwner();
  await db.query(`update horsegpt.animals set name = 'Test Sire Brightstar Junior' where id = $1`, [young]);
  const foal = await horse(a, { foal_year: 2020, sire: "Test Sire Brightstar" });
  await asOwner();
  const row = await one(`select parent_name, trust_level, parent_animal_id from horsegpt.animal_parentage where animal_id = $1 and side = 'sire'`, [foal]);
  assert(row.parent_name === "Test Sire Brightstar" && row.trust_level === 5 && row.parent_animal_id === null, JSON.stringify(row));
  await as("authenticated", a);
  const c = (await db.query(`select id from horsegpt.parent_candidates($1, 'sire')`, [foal])).rows.map((r) => r.id);
  assert(c.includes(sire) && !c.includes(young), JSON.stringify(c));
  await db.query(`select horsegpt.parent_link($1, 'sire', $2)`, [foal, sire]);
  await mustFail(`select horsegpt.parent_link($1, 'sire', $2)`, [foal, young], /HG_NOT_A_MATCH/);
});

await check("no match: an unclaimed dam page is made once, reused, and claimed with proof through staff", async () => {
  const [a, b, c, boss] = [await member(), await member(), await member(), await (async () => { await asOwner(); return newAdmin(); })()];
  const f1 = await horse(a, { dam: "Test Unclaimed Mare" });
  const f2 = await horse(b, { dam: "test unclaimed mare" });
  await as("authenticated", a);
  const d1 = (await one(`select horsegpt.parent_unclaimed_make($1, 'dam') id`, [f1])).id;
  await as("authenticated", b);
  const d2 = (await one(`select horsegpt.parent_unclaimed_make($1, 'dam') id`, [f2])).id;
  assert(d1 === d2, "duplicate unclaimed page");
  await asOwner();
  const u = await one(`select owner_id, sex, visibility from horsegpt.animals where id = $1`, [d1]);
  assert(u.owner_id === null && u.sex === "mare" && u.visibility === "members", JSON.stringify(u));
  await mustFail(`insert into horsegpt.animals (owner_id, name) values (null, 'Test No Owner')`, [], /animals_owner_or_unclaimed|null value/);
  await as("authenticated", c);
  await mustFail(`select horsegpt.horse_unclaimed_claim($1)`, [d1], /HG_PROOF_NEEDED/);
  const t = (await one(`select horsegpt.horse_unclaimed_claim($1, $2) id`, [d1, `${c}/papers.jpg`])).id;
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_decide_claim($1, true, 'papers match')`, [t]);
  await asOwner();
  const after = await one(`select owner_id, unclaimed_since from horsegpt.animals where id = $1`, [d1]);
  assert(after.owner_id === c && after.unclaimed_since === null, JSON.stringify(after));
});

await finish();
