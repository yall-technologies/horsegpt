// Row-level security and RPC tests for 20261216120000_horsegpt_horses_results.sql, run AS the signed-in role
// ("authenticated" with a JWT subject), as "anon", and as "service_role" for the server-only functions.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_horses_results_1.mjs
// Part 1 of 4.
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { q, one, n, expect, member, admin, horse, NEW_TABLES } from "./harness/horses_results-helpers.mjs";

// ---------------------------------------------------------------------------
await check("anon: every new table, lockbox table and function is closed", async () => {
  await as("anon", null);
  for (const t of NEW_TABLES) await mustFail(`select 1 from horsegpt.${t} limit 1`, [], /permission denied/);
  for (const t of ["animal_identifiers", "transfer_codes", "upload_rights_tokens"])
    await mustFail(`select 1 from horsegpt_lockbox.${t} limit 1`, [], /permission denied/);
  for (const f of ["select * from horsegpt.my_horses()", "select * from horsegpt.event_search()",
    "select horsegpt.public_event_page('x')", "select * from horsegpt.share_link_resolve('x')",
    "select horsegpt.confirm_upload_rights('x', 'Name')", "select * from horsegpt.leaderboard()",
    "select horsegpt.tie_add(gen_random_uuid(), 'rider')", "select horsegpt.publish_due_uploads()"])
    await mustFail(f, [], /permission denied/);
});
await check("signed-in members cannot reach the lockbox or server-only functions", async () => {
  const a = await member();
  await as("authenticated", a);
  for (const t of ["animal_identifiers", "transfer_codes", "upload_rights_tokens"])
    await mustFail(`select 1 from horsegpt_lockbox.${t} limit 1`, [], /permission denied/);
  for (const f of ["select horsegpt.public_event_page('x')", "select * from horsegpt.share_link_resolve('x')",
    "select horsegpt.confirm_upload_rights('x', 'Name')", "select horsegpt.publish_due_uploads()",
    "select * from horsegpt.results_alert_targets(gen_random_uuid())", "select * from horsegpt.watchers_for('event','x','results')",
    "select horsegpt.public_horse_results(gen_random_uuid())", "select * from horsegpt.bloodline_watchers('{}','{}','for_sale')",
    "select horsegpt._publish_upload(gen_random_uuid(), null, false)", "select horsegpt._animal_do_transfer(gen_random_uuid(), gen_random_uuid(), null, null)"])
    await mustFail(f, [], /permission denied/);
  for (const t of ["results", "result_payouts", "animal_ties", "animal_transfers", "horse_revisions", "share_links"])
    await mustFail(`insert into horsegpt.${t} default values`, [], /permission denied/);
});
// ---------------------------------------------------------------------------
// Horses
// ---------------------------------------------------------------------------
await check("animals: new horse gets an owner tie; 'team' horses show to tied people only; 'private' to the owner only", async () => {
  const a = await member(), b = await member(), c = await member();
  const team = await horse(a, { visibility: "team" });
  const priv = await horse(a, { visibility: "private" });
  const tie = await one(`select role, permission, status from horsegpt.animal_ties where animal_id = $1`, [team]);
  expect(tie.role === "owner" && tie.permission === "manage" && tie.status === "active", "owner tie missing");
  await as("authenticated", a);
  const t1 = await one(`select horsegpt.tie_add($1, 'trainer', $2) id`, [team, b]);
  const t2 = await one(`select horsegpt.tie_add($1, 'trainer', $2) id`, [priv, b]);
  await as("authenticated", b);
  await db.query(`select horsegpt.tie_respond($1, true)`, [t1.id]);
  await db.query(`select horsegpt.tie_respond($1, true)`, [t2.id]);
  expect(await n(`select count(*) n from horsegpt.animals where id = $1`, [team]) === 1, "tied trainer cannot see team horse");
  expect(await n(`select count(*) n from horsegpt.animals where id = $1`, [priv]) === 0, "tied trainer sees private horse");
  await as("authenticated", c);
  expect(await n(`select count(*) n from horsegpt.animals where id in ($1, $2)`, [team, priv]) === 0, "stranger sees team/private horse");
});
await check("animals: editors (edit permission) change facts but not owner, visibility or sale status; history logs every change", async () => {
  const a = await member(), b = await member(), c = await member();
  const h = await horse(a);
  await as("authenticated", a);
  const t = await one(`select horsegpt.tie_add($1, 'trainer', $2, null, 'edit') id`, [h, b]);
  await as("authenticated", c);
  const u0 = await db.query(`update horsegpt.animals set markings = 'hack' where id = $1`, [h]);
  expect(u0.rowCount === 0, "stranger edited a horse");
  await as("authenticated", b);
  const u1 = await db.query(`update horsegpt.animals set markings = 'star' where id = $1`, [h]);
  expect(u1.rowCount === 0, "pending tie gave edit rights");
  await db.query(`select horsegpt.tie_respond($1, true)`, [t.id]);
  await db.query(`update horsegpt.animals set markings = 'star, snip', jobs = '{competing}' where id = $1`, [h]);
  await mustFail(`update horsegpt.animals set visibility = 'private' where id = $1`, [h], /HG_OWNER_ONLY/);
  await mustFail(`update horsegpt.animals set sale_status = 'for_sale' where id = $1`, [h], /HG_OWNER_ONLY/);
  await as("authenticated", a);
  await mustFail(`update horsegpt.animals set owner_id = $2 where id = $1`, [h, b], /HG_USE_TRANSFER/);
  await db.query(`update horsegpt.animals set sale_status = 'for_sale', visibility = 'team' where id = $1`, [h]);
  const rev = await q(`select field, new_value, changed_by from horsegpt.horse_revisions where animal_id = $1 order by id`, [h]);
  const fields = rev.map((r) => r.field).join(",");
  expect(fields.includes("markings") && fields.includes("jobs") && fields.includes("sale_status"), "history missing: " + fields);
  expect(rev.find((r) => r.field === "markings").changed_by === b, "history lost who changed it");
  await as("authenticated", c);
  expect(await n(`select count(*) n from horsegpt.horse_revisions where animal_id = $1`, [h]) === 0, "stranger reads history of a team horse");
});
await check("horse_add_from_registry: links, syncs registry_ref, refuses a second owner, ties other roles; registry_link_lookup", async () => {
  const a = await member(), b = await member();
  await as("authenticated", a);
  const id = (await one(`select horsegpt.horse_add_from_registry('REG-1001', 'SAMPLE BRISK ARROW', 'owner', 'Quarter Horse', 'mare', 'sorrel', 2010) id`)).id;
  const row = await one(`select registry_ref, owner_id from horsegpt.animals where id = $1`, [id]);
  expect(row.registry_ref === "REG-1001" && row.owner_id === a, "registry link not saved");
  await db.query(`insert into horsegpt.horse_links (animal_id, registry_horse_id) values ($1, 'REG-1001-DUP')`, [id]);
  expect(await n(`select count(*) n from horsegpt.horse_links where animal_id = $1`, [id]) === 2, "duplicate registry row not listed");
  await as("authenticated", b);
  await mustFail(`select horsegpt.horse_add_from_registry('REG-1001', 'X')`, [], /HG_ALREADY_LINKED/);
  await mustFail(`insert into horsegpt.horse_links (animal_id, registry_horse_id) values ($1, 'REG-9')`, [id], /row-level security/);
  const again = (await one(`select horsegpt.horse_add_from_registry('REG-1001', 'X', 'rider') id`)).id;
  expect(again === id, "rider tie not put on the existing page");
  const t = await one(`select status, role from horsegpt.animal_ties where animal_id = $1 and party_user_id = $2`, [id, b]);
  expect(t.status === "pending" && t.role === "rider", "rider tie request missing");
  const lk = await q(`select * from horsegpt.registry_link_lookup(array['REG-1001','NOPE'])`);
  expect(lk.length === 1 && lk[0].animal_id === id, "lookup wrong");
  await mustFail(`select horsegpt.horse_add_from_registry('', 'X')`, [], /HG_BAD_INPUT/);
});
await check("ties: managers tie people, people ask to be tied, private ties stay with the two sides; end and permission rules", async () => {
  const a = await member(), b = await member(), c = await member(), d = await member();
  const h = await horse(a);
  await as("authenticated", c);
  await mustFail(`select horsegpt.tie_add($1, 'rider', $2)`, [h, b], /HG_NOT_ALLOWED/);
  await mustFail(`select horsegpt.tie_add($1, 'owner', $2)`, [h, c], /HG_BAD_ROLE/);
  const req = (await one(`select horsegpt.tie_add($1, 'rider', $2, null, 'manage') id`, [h, c])).id; // self request: view only
  await mustFail(`select horsegpt.tie_respond($1, true)`, [req], /HG_NOT_ALLOWED/);
  await as("authenticated", a);
  await db.query(`select horsegpt.tie_respond($1, true)`, [req]);
  const r = await one(`select status, permission from horsegpt.animal_ties where id = $1`, [req]);
  expect(r.status === "active" && r.permission === "view", "self request not approved as view");
  const priv = (await one(`select horsegpt.tie_add($1, 'lessee', $2, null, 'edit', null, 'private') id`, [h, b])).id;
  await as("authenticated", d);
  expect(await n(`select count(*) n from horsegpt.animal_ties where id = $1`, [priv]) === 0, "member sees private tie");
  expect(await n(`select count(*) n from horsegpt.animal_ties where id = $1`, [req]) === 1, "member cannot see public active tie");
  await as("authenticated", b);
  expect(await n(`select count(*) n from horsegpt.animal_ties where id = $1`, [priv]) === 1, "tied person cannot see own pending tie");
  await db.query(`select horsegpt.tie_respond($1, true)`, [priv]);
  await mustFail(`select horsegpt.tie_set_permission($1, 'manage')`, [priv], /HG_NOT_ALLOWED/);
  await as("authenticated", a);
  await db.query(`select horsegpt.tie_set_permission($1, 'manage')`, [priv]);
  await as("authenticated", b);
  const t3 = (await one(`select horsegpt.tie_add($1, 'trainer', $2, null, 'edit') id`, [h, d])).id;
  await mustFail(`select horsegpt.tie_add($1, 'trainer', $2, null, 'manage')`, [h, d], /HG_OWNER_ONLY/);
  await as("authenticated", d);
  await db.query(`select horsegpt.tie_end($1)`, [t3]);
  expect((await one(`select status from horsegpt.animal_ties where id = $1`, [t3])).status === "declined", "pending tie not declined on end");
  await as("authenticated", a);
  const own = (await one(`select id from horsegpt.animal_ties where animal_id = $1 and role = 'owner'`, [h])).id;
  await mustFail(`select horsegpt.tie_end($1)`, [own], /HG_USE_TRANSFER/);
  await db.query(`select horsegpt.tie_end($1)`, [req]);
  await as("authenticated", c);
  expect(await n(`select count(*) n from horsegpt.my_horses() where id = $1`, [h]) === 0, "ended tie still lists the horse");
});
await check("tie to a page: the page owner accepts; profile_horses lists the horse on the farm page", async () => {
  const a = await member(), f = await member();
  const h = await horse(a);
  await as("authenticated", f);
  const farm = (await one(`insert into horsegpt.profiles (kind, slug, name) values ('farm', 'cedar-draw', 'Cedar Draw') returning id`)).id;
  await as("authenticated", a);
  const t = (await one(`select horsegpt.tie_add($1, 'standing_location', null, $2) id`, [h, farm])).id;
  await mustFail(`select horsegpt.tie_respond($1, true)`, [t], /HG_NOT_ALLOWED/);
  await as("authenticated", f);
  await db.query(`select horsegpt.tie_respond($1, true)`, [t]);
  const rows = await q(`select * from horsegpt.profile_horses($1)`, [farm]);
  expect(rows.length === 1 && rows[0].role === "standing_location", "farm page does not list the horse");
});
await check("transfer: owner offers, buyer accepts; seller keeps a dated 'owned until' tie and loses edit rights", async () => {
  const s = await member(), buyer = await member(), x = await member();
  const h = await horse(s);
  await as("authenticated", x);
  await mustFail(`select * from horsegpt.animal_transfer_offer($1, $2)`, [h, x], /HG_OWNER_ONLY/);
  await as("authenticated", s);
  const off = await one(`select * from horsegpt.animal_transfer_offer($1, $2, current_date + 1, 'sold at the sale')`, [h, buyer]);
  expect(off.code === null, "named offer should not make a code");
  await as("authenticated", x);
  await mustFail(`select horsegpt.animal_transfer_respond($1, true)`, [off.transfer_id], /HG_NOT_ALLOWED/);
  expect(await n(`select count(*) n from horsegpt.animal_transfers`) === 0, "outsider sees transfers");
  await as("authenticated", buyer);
  await db.query(`select horsegpt.animal_transfer_respond($1, true)`, [off.transfer_id]);
  await asOwner();
  expect((await one(`select owner_id from horsegpt.animals where id = $1`, [h])).owner_id === buyer, "owner not moved");
  const old = await one(`select status, end_date::text e from horsegpt.animal_ties where animal_id = $1 and party_user_id = $2 and role = 'owner'`, [h, s]);
  const tomorrow = (await one(`select (current_date + 1)::text d`)).d;
  expect(old.status === "ended" && old.e === tomorrow, "seller 'owned until' tie wrong: " + JSON.stringify(old));
  await as("authenticated", s);
  const up = await db.query(`update horsegpt.animals set markings = 'x' where id = $1`, [h]);
  expect(up.rowCount === 0, "seller can still edit");
  const ties = await q(`select role, status from horsegpt.animal_ties where animal_id = $1 order by created_at`, [h]);
  expect(ties.length === 2, "ownership history not visible to members: " + JSON.stringify(ties));
  const hist = await q(`select field from horsegpt.horse_revisions where animal_id = $1 and source = 'transfer'`, [h]);
  expect(hist.some((r) => r.field === "owner_id"), "transfer not in history");
});
await check("transfer by one-time code; claims with proof: owner declines, admin approves; append-only", async () => {
  const s = await member(), buyer = await member(), claimer = await member(), boss = await admin();
  const h = await horse(s);
  await as("authenticated", s);
  const off = await one(`select * from horsegpt.animal_transfer_offer($1)`, [h]);
  expect(/^[A-Za-z0-9_-]{16}$/.test(off.code), "no code");
  await as("authenticated", buyer);
  await mustFail(`select horsegpt.animal_claim_with_code('wrong-code-123')`, [], /HG_BAD_CODE/);
  expect((await one(`select horsegpt.animal_claim_with_code($1) id`, [off.code])).id === h, "code did not move the horse");
  await mustFail(`select horsegpt.animal_claim_with_code($1)`, [off.code], /HG_BAD_CODE/);
  await as("authenticated", claimer);
  await mustFail(`select horsegpt.animal_claim($1)`, [h], /HG_PROOF_NEEDED/);
  await mustFail(`select horsegpt.animal_claim($1, $2)`, [h, `${buyer}/papers.jpg`], /HG_BAD_PROOF/);
  const c1 = (await one(`select horsegpt.animal_claim($1, $2, null, 'my papers') id`, [h, `${claimer}/papers.jpg`])).id;
  await mustFail(`update horsegpt.animal_transfers set status = 'approved' where id = $1`, [c1], /permission denied/);
  await as("authenticated", buyer);
  await db.query(`select horsegpt.animal_transfer_respond($1, false, 'not yours')`, [c1]);
  await as("authenticated", claimer);
  const c2 = (await one(`select horsegpt.animal_claim($1, $2) id`, [h, `${claimer}/papers2.jpg`])).id;
  await mustFail(`select horsegpt.admin_decide_claim($1, true)`, [c2], /Only an admin/);
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_decide_claim($1, true, 'papers match')`, [c2]);
  expect((await one(`select owner_id from horsegpt.animals where id = $1`, [h])).owner_id === claimer, "admin approval did not move the horse");
  await as("authenticated", claimer);
  const c3 = await one(`select * from horsegpt.animal_transfer_offer($1, $2)`, [h, buyer]);
  await db.query(`select horsegpt.animal_transfer_cancel($1)`, [c3.transfer_id]);
  await mustFail(`select horsegpt.animal_transfer_cancel($1)`, [c3.transfer_id], /HG_NOT_PENDING/);
});
await check("animal_photos: editors and media managers add photos in their own folder; members see them; strangers cannot add", async () => {
  const a = await member(), m = await member(), x = await member();
  const h = await horse(a);
  const hp = await horse(a, { visibility: "private" });
  await as("authenticated", a);
  await db.query(`insert into horsegpt.animal_photos (animal_id, path, is_cover) values ($1, $2, true)`, [h, `${a}/dash.jpg`]);
  await db.query(`insert into horsegpt.animal_photos (animal_id, path) values ($1, $2)`, [hp, `${a}/secret.jpg`]);
  await mustFail(`insert into horsegpt.animal_photos (animal_id, path) values ($1, $2)`, [h, `${x}/dash.jpg`], /animal_photos_own_folder/);
  const t = (await one(`select horsegpt.tie_add($1, 'media_manager', $2) id`, [h, m])).id;
  await as("authenticated", m);
  await db.query(`select horsegpt.tie_respond($1, true)`, [t]);
  await db.query(`insert into horsegpt.animal_photos (animal_id, path) values ($1, $2)`, [h, `${m}/side.jpg`]);
  await as("authenticated", x);
  await mustFail(`insert into horsegpt.animal_photos (animal_id, path) values ($1, $2)`, [h, `${x}/x.jpg`], /row-level security/);
  expect(await n(`select count(*) n from horsegpt.animal_photos where animal_id = $1`, [h]) === 2, "members cannot see photos");
  expect(await n(`select count(*) n from horsegpt.animal_photos where animal_id = $1`, [hp]) === 0, "private horse photos leak");
  const d = await db.query(`delete from horsegpt.animal_photos where animal_id = $1`, [h]);
  expect(d.rowCount === 0, "stranger deleted photos");
});
await check("identifiers: microchip private to editors, registration shown to members, lookup by number never returns the number", async () => {
  const a = await member(), b = await member();
  const h = await horse(a, { name: "Chip Horse" });
  await as("authenticated", a);
  await db.query(`select horsegpt.animal_identifier_add($1, 'microchip', '985 112 003 456 789')`, [h]);
  await db.query(`select horsegpt.animal_identifier_add($1, 'registration', 'AQHA-5551234', 'AQHA')`, [h]);
  expect((await q(`select * from horsegpt.animal_identifiers($1)`, [h])).length === 2, "owner cannot read numbers");
  await as("authenticated", b);
  await mustFail(`select horsegpt.animal_identifier_add($1, 'microchip', '123456')`, [h], /HG_NOT_ALLOWED/);
  const seen = await q(`select kind from horsegpt.animal_identifiers($1)`, [h]);
  expect(seen.length === 1 && seen[0].kind === "registration", "member sees microchip");
  const found = await q(`select * from horsegpt.animal_find_by_number('985112003456789')`);
  expect(found.length === 1 && found[0].animal_id === h && !("value" in found[0]), "lookup by chip failed");
  expect((await q(`select * from horsegpt.animal_find_by_number('12')`)).length === 0, "short lookups allowed");
  const id = (await asOwner(), await one(`select id from horsegpt_lockbox.animal_identifiers where kind = 'microchip'`)).id;
  await as("authenticated", b);
  await mustFail(`select horsegpt.animal_identifier_remove($1)`, [id], /HG_NOT_ALLOWED/);
  await as("authenticated", a);
  await db.query(`select horsegpt.animal_identifier_remove($1)`, [id]);
});
await check("parentage and pedigree notes: editors add sire/dam; notes private or shared; blocked authors hidden", async () => {
  const a = await member(), b = await member(), c = await member();
  const h = await horse(a);
  await as("authenticated", a);
  await db.query(`insert into horsegpt.animal_parentage (animal_id, side, parent_name, source, source_ref) values ($1, 'dam', 'Lacey Doc', 'web', 'https://example.test/lacey')`, [h]);
  await db.query(`insert into horsegpt.pedigree_notes (animal_id, body) values ($1, 'private thought')`, [h]);
  await db.query(`insert into horsegpt.pedigree_notes (registry_horse_id, body, visibility) values ('REG-77', 'Sample Quiet Blaze line crosses well', 'members')`);
  await as("authenticated", b);
  await mustFail(`insert into horsegpt.animal_parentage (animal_id, side, parent_name) values ($1, 'sire', 'Fake')`, [h], /row-level security/);
  expect(await n(`select count(*) n from horsegpt.animal_parentage where animal_id = $1`, [h]) === 1, "member cannot read parentage");
  expect(await n(`select count(*) n from horsegpt.pedigree_notes`) === 1, "member sees private note or misses the shared one");
  const u = await db.query(`update horsegpt.pedigree_notes set body = 'x'`);
  expect(u.rowCount === 0, "member edited someone's note");
  await as("authenticated", c);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [a]);
  expect(await n(`select count(*) n from horsegpt.pedigree_notes`) === 0, "blocked author's note still shows");
});
await check("data_fixes: members suggest, see their own; the horse owner sees fixes on the horse; only admins review", async () => {
  const a = await member(), b = await member(), c = await member(), boss = await admin();
  const h = await horse(a);
  await as("authenticated", b);
  const f = (await one(`insert into horsegpt.data_fixes (target_kind, target_id, kind, other_target_id, note) values ('animal', $1, 'same_horse', 'REG-5', 'same horse') returning id`, [h])).id;
  await mustFail(`insert into horsegpt.data_fixes (reporter, target_kind, target_id, kind) values ($1, 'animal', 'x', 'fix')`, [c], /permission denied/);
  await mustFail(`select horsegpt.admin_review_fix($1, 'accepted')`, [f], /Only an admin/);
  await as("authenticated", c);
  expect(await n(`select count(*) n from horsegpt.data_fixes`) === 0, "other member sees the fix");
  await as("authenticated", a);
  expect(await n(`select count(*) n from horsegpt.data_fixes where id = $1`, [f]) === 1, "horse owner cannot see the fix");
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_review_fix($1, 'done', 'merged by hand')`, [f]);
  expect((await one(`select status from horsegpt.data_fixes where id = $1`, [f])).status === "done", "review not saved");
});

await finish();
