// My Horses W12 S18 (20261219148000_horsegpt_my_horses_dna.sql): DNA parentage orders. Editors order (one open order
// at a time, price copied from Admin Studio), only staff move steps (logged), and other members see nothing.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_my_horses_dna.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember, admin as newAdmin } from "./harness/profiles_social-helpers.mjs";

const member = async () => { await asOwner(); return newMember(); };

await check("an editor orders one kit at a price from Admin Studio; strangers can't order or see it", async () => {
  const [a, x] = [await member(), await member()];
  await as("authenticated", a);
  const h = (await one(`insert into horsegpt.animals (name) values ('Test DNA Horse') returning id`)).id;
  const o = (await one(`select horsegpt.dna_order_start($1) id`, [h])).id;
  const row = await one(`select status, price_cents, lab from horsegpt.dna_orders where id = $1`, [o]);
  assert(row.status === "ordered" && row.price_cents === 4500 && row.lab === "uc_davis_vgl", JSON.stringify(row));
  await mustFail(`select horsegpt.dna_order_start($1)`, [h], /HG_DNA_OPEN/);
  await mustFail(`select horsegpt.dna_order_step($1, 'kit_sent', null, null, null, null)`, [o], /Admins only/);
  await as("authenticated", x);
  await mustFail(`select horsegpt.dna_order_start($1)`, [h], /HG_NOT_EDITOR/);
  assert((await db.query(`select 1 from horsegpt.dna_orders where id = $1`, [o])).rows.length === 0, "stranger saw the order");
});

await check("staff move the steps; a parent the lab excludes is kept; each step is logged and dated", async () => {
  const a = await member();
  await asOwner();
  const boss = await newAdmin();
  await as("authenticated", a);
  const h = (await one(`insert into horsegpt.animals (name) values ('Test DNA Horse Two') returning id`)).id;
  const o = (await one(`select horsegpt.dna_order_start($1) id`, [h])).id;
  await as("authenticated", boss);
  await db.query(`select horsegpt.dna_order_step($1, 'kit_sent', 'Mailed', null, null, null)`, [o]);
  await db.query(`select horsegpt.dna_order_step($1, 'not_matched', 'Dam excluded', true, false, null)`, [o]);
  await as("authenticated", a);
  const r = await one(`select status, sire_ok, dam_ok, (select count(*)::int from horsegpt.dna_order_events e where e.order_id = o.id) n from horsegpt.dna_orders o where id = $1`, [o]);
  assert(r.status === "not_matched" && r.sire_ok === true && r.dam_ok === false && r.n === 3, JSON.stringify(r));
  assert((await one(`select horsegpt.dna_order_start($1) id`, [h])).id, "re-test not allowed after a mismatch");
  await asOwner();
  assert((await one(`select count(*)::int n from horsegpt.audit_log where actor = $1 and action = 'my_horses.dna_step'`, [boss])).n === 2, "steps not logged");
});

await finish();
