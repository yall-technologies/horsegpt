// The off switch for outside sources: admins only, with a reason, and events follow it at once (SAAS-192).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_source_switch.mjs
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, one, member, admin } from "./harness/billing_admin-helpers.mjs";

const eq = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
const wpra = async () => { await asOwner(); return (await one(`select id from horsegpt.data_sources where name = 'WPRA'`)).id; };

await check("every listed source can be recognised, and all start on", async () => {
  await asOwner();
  eq(await one(`select count(*)::int bad from horsegpt.data_sources where killed
                 or (match_hosts = '{}' and match_labels = '{}' and match_refs = '{}' and match_reads = '{}')`), { bad: 0 }, "list");
});

await check("off hides that source's events from members, on brings them back, both are logged", async () => {
  const id = await wpra();
  const [boss, owner, rider] = [await admin(), await member(), await member()];
  await asOwner();
  await db.query(`insert into horsegpt.producer_applications (user_id, org_name, status, reviewed_at) values ($1, 'Sample Shows', 'approved', now())`, [owner]);
  await as("authenticated", owner);
  await asOwner(); // still signed in as the producer, with the table owner's rights
  const { id: ev } = await one(`insert into horsegpt.events (owner_id, name, slug, status, starts_on, ends_on, data_source_id)
    values ($1, 'Sample rodeo', 'sample-rodeo-192', 'published', current_date, current_date, $2) returning id`, [owner, id]);
  const seen = async (who) => { await as("authenticated", who); return (await db.query(`select 1 from horsegpt.events where id = $1`, [ev])).rowCount; };
  const flip = async (off) => { await as("authenticated", boss); return (await one(`select horsegpt.admin_source_switch($1, $2, 'A letter from their lawyer') k`, [id, off])).k; };
  eq(await seen(rider), 1, "before");
  eq([await flip(true), await flip(true)], [true, false], "off, then off again");
  eq([await seen(rider), await seen(owner), await seen(boss)], [0, 0, 1], "off");
  eq(await flip(false), true, "on");
  eq(await seen(rider), 1, "after");
  await asOwner();
  eq((await db.query(`select action from horsegpt.audit_log where target_id = $1 order by action`, [id])).rows.map((r) => r.action), ["source.off", "source.on"], "log");
});

await check("a short reason, a member and a stranger are all refused", async () => {
  const id = await wpra();
  const [boss, rider] = [await admin(), await member()];
  await as("authenticated", boss);
  await mustFail(`select horsegpt.admin_source_switch($1, true, 'x')`, [id], /longer reason/);
  await as("authenticated", rider);
  await mustFail(`select horsegpt.admin_source_switch($1, true, 'because I want to')`, [id], /Only an admin/);
  await mustFail(`select horsegpt.admin_source_add('Mine', 'mine.test')`, [], /Only an admin/);
  await as("anon", null);
  await mustFail(`select horsegpt.admin_source_switch($1, true, 'because I want to')`, [id]);
});

await check("a new site is added by its web address, once", async () => {
  const boss = await admin();
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_source_add('Sample results', 'https://www.Sample-Results.test/2026?x=1')`);
  eq(await one(`select match_hosts h from horsegpt.data_sources where name = 'Sample results'`), { h: ["sample-results.test"] }, "address");
  await mustFail(`select horsegpt.admin_source_add('Again', 'sample-results.test')`, [], /already on the list/);
  await mustFail(`select horsegpt.admin_source_add('Bad', 'not a site')`, [], /not a web address/);
});

await finish();
