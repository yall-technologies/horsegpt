// My Horses E3 / W7 (20261219142000_horsegpt_my_horses_levels.sql): one home for access. Tie levels stay in step
// with the old columns; horse_level drives view, edit, manage and add records; presets give access; lent cards open
// by link until they end, log each open, and a card for a named member opens only for them.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_my_horses_levels.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember, admin as newAdmin } from "./harness/profiles_social-helpers.mjs";

const member = async () => { await asOwner(); return newMember(); };
async function horse(owner, visibility = "members") {
  await as("authenticated", owner);
  return (await one(`insert into horsegpt.animals (name, visibility) values ('Test Level Horse', $1) returning id`, [visibility])).id;
}
const can = async (who, h) => {
  await as("authenticated", who);
  return one(`select horsegpt.horse_my_level($1) l, horsegpt.can_view_animal($1) v, horsegpt.can_edit_animal($1) e,
    horsegpt.can_manage_animal($1) m, horsegpt.can_add_animal_records($1) ag, horsegpt.can_add_animal_records($1, 'health') ah`, [h]);
};

await check("tie levels and the old columns stay in step both ways", async () => {
  const [a, b] = [await member(), await member()];
  const h = await horse(a);
  await asOwner();
  const t = (await one(`insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status) values ($1, $2, 'trainer', 'edit', 'active') returning id, level`, [h, b]));
  assert(t.level === "edit", `level ${t.level}`);
  const u = await one(`update horsegpt.animal_ties set level = 'add_records' where id = $1 returning permission, can_add_records`, [t.id]);
  assert(u.permission === "view" && u.can_add_records === true, JSON.stringify(u));
  const w = await one(`update horsegpt.animal_ties set permission = 'manage' where id = $1 returning level`, [t.id]);
  assert(w.level === "owner", `level ${w.level}`);
});

await check("each level gives what it says, and the care team sees a team-only horse", async () => {
  const [a, v, ad, e, vet, x] = [await member(), await member(), await member(), await member(), await member(), await member()];
  const h = await horse(a, "team");
  await asOwner();
  for (const [u, lvl] of [[v, "view"], [ad, "add_records"], [e, "edit"]]) {
    await db.query(`insert into horsegpt.animal_ties (animal_id, party_user_id, role, level, status) values ($1, $2, 'trainer', $3, 'active')`, [h, u, lvl]);
  }
  await db.query(`insert into horsegpt.horse_shares (animal_id, user_id, role, can_see_health) values ($1, $2, 'vet', true)`, [h, vet]);
  const o = await can(a, h); assert(o.l === 4 && o.m && o.e, JSON.stringify(o));
  const rv = await can(v, h); assert(rv.l === 1 && rv.v && !rv.e && !rv.ag, JSON.stringify(rv));
  const ra = await can(ad, h); assert(ra.l === 2 && ra.ag && !ra.ah && !ra.e, JSON.stringify(ra));
  const re = await can(e, h); assert(re.l === 3 && re.e && re.ah && !re.m, JSON.stringify(re));
  const rc = await can(vet, h); assert(rc.l === 1 && rc.v && !rc.e, JSON.stringify(rc));
  const rx = await can(x, h); assert(rx.l === 0 && !rx.v, JSON.stringify(rx));
});

await check("a preset gives access (owner only), with its health areas kept for Horse Health", async () => {
  const [a, f, x] = [await member(), await member(), await member()];
  const h = await horse(a);
  await as("authenticated", x);
  await mustFail(`select horsegpt.access_give($1, $2, 'farrier')`, [h, f], /HG_NOT_OWNER/);
  await as("authenticated", a);
  await db.query(`select horsegpt.access_give($1, $2, 'farrier')`, [h, f]);
  await asOwner();
  const t = await one(`select role, level, preset from horsegpt.animal_ties where animal_id = $1 and party_user_id = $2`, [h, f]);
  assert(t.role === "care" && t.level === "view" && t.preset === "farrier", JSON.stringify(t));
  const s = await one(`select health_areas, can_see_health from horsegpt.horse_shares where animal_id = $1 and user_id = $2`, [h, f]);
  assert(s.health_areas.join() === "farrier" && !s.can_see_health, JSON.stringify(s));
  await as("authenticated", a);
  const list = (await one(`select horsegpt.access_list($1) j`, [h])).j;
  assert(list.some((r) => r.preset === "farrier"), JSON.stringify(list));
  await as("authenticated", x);
  assert((await one(`select horsegpt.access_list($1) j`, [h])).j.length === 0, "stranger read the access list");
});

await check("lent cards: open by link with only what's switched on, logged, a named card opens only for them, ends", async () => {
  const [a, b, x] = [await member(), await member(), await member()];
  const h = await horse(a, "team");
  await as("authenticated", x);
  await mustFail(`select horsegpt.lent_card_make($1, null, 'Hauler', null, '{}')`, [h], /HG_NOT_OWNER/);
  await as("authenticated", a);
  await mustFail(`select horsegpt.lent_card_make($1, null, 'Hauler', 9999, '{}')`, [h], /HG_BAD_DAYS/);
  const link = (await one(`select horsegpt.lent_card_make($1, null, 'Hauler', null, '{notes}', '555 010 0199', 'Loads on the left') j`, [h])).j;
  const named = (await one(`select horsegpt.lent_card_make($1, $2, null, 2, '{contact}', '555 010 0199') j`, [h, b])).j;
  await as("anon", null);
  const open = (await one(`select horsegpt.lent_card_open($1) j`, [link.token])).j;
  assert(open.state === "open" && open.notes === "Loads on the left" && open.contact === undefined && open.name, JSON.stringify(open));
  assert((await one(`select horsegpt.lent_card_open($1) j`, [named.token])).j.state === "missing", "named card opened for a visitor");
  const rb = await can(b, h); assert(rb.l === 1 && rb.v, JSON.stringify(rb));
  await as("authenticated", b);
  assert((await one(`select horsegpt.lent_card_open($1) j`, [named.token])).j.contact === "555 010 0199", "named card hid contact");
  await as("authenticated", a);
  const cards = (await one(`select horsegpt.lent_cards_for($1) j`, [h])).j;
  assert(cards.length === 2 && cards.find((c) => c.id === link.id).opens.length === 1, JSON.stringify(cards));
  await db.query(`select horsegpt.lent_card_end($1)`, [named.id]);
  assert((await can(b, h)).l === 0, "ended card still gives access");
  await as("anon", null);
  await mustFail(`select * from horsegpt.horse_lent_cards`, [], /permission denied/);
  await asOwner();
  await db.query(`update horsegpt.feature_switches set enabled = false where key = 'my_horses_lent_cards_on'`);
  await as("anon", null);
  assert((await one(`select horsegpt.lent_card_open($1) j`, [link.token])).j.state === "ended", "switch off left the card open");
});

await check("helper presets: admins only, logged", async () => {
  const [x, boss] = [await member(), await (async () => { await asOwner(); return newAdmin(); })()];
  await as("authenticated", x);
  await mustFail(`select horsegpt.helper_preset_save('hauler', 'Hauler', 'agent', 'view', false, '{}', false, 5, 'Trip card.', 7, true)`, [], /Admins only/);
  await as("authenticated", boss);
  await db.query(`select horsegpt.helper_preset_save('hauler', 'Hauler', 'agent', 'view', false, '{}', false, 5, 'Trip card.', 7, true)`);
  await asOwner();
  assert((await one(`select days from horsegpt.helper_presets where key = 'hauler'`)).days === 5, "not saved");
  assert((await one(`select count(*)::int n from horsegpt.audit_log where action = 'my_horses.preset' and actor = $1`, [boss])).n === 1, "not logged");
});

await finish();
