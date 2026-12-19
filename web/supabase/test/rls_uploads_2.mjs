// Uploads and records: row-level security, review flow and reading-queue tests, run AS the signed-in role
// ("authenticated" with a JWT subject) or as service_role where a worker is meant to run. The old extract-upload
// edge function (direct Gemini calls, no usage ledger) was retired Dec 19, 2026 on Kinnon's yes: uploads are read only
// through core/ai. The reading-queue functions stay in the database until the history cleanup decides them.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_uploads_2.mjs
// Part 2.
import { randomUUID } from "node:crypto";
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, assert, member, admin, sha, addUpload, claim, complete, paperResult, readPaper, fieldId, horse, clearQueue } from "./harness/uploads-helpers.mjs";

await check("save: nothing becomes a fact before the tap; then facts carry file, page, words, confidence and who confirmed", async () => {
  await asOwner();
  await clearQueue();
  const a = await member();
  const b = await member();
  const { up } = await readPaper(a);
  const h = await horse(a, "SAMPLE NOBLE GROVE", "private");
  await as("authenticated", a);
  for (const fld of ["horse.registered_name", "horse.reg_no", "horse.color"]) {
    await db.query(`select horsegpt.upload_field_match($1, 'animal', $2, 1)`, [await fieldId(up, fld), h]);
  }
  await as("authenticated", a);
  assert((await db.query(`select 1 from horsegpt.facts`)).rowCount === 0, "facts before Save");
  await mustFail(`select horsegpt.upload_save($1, false)`, [up], /HG_REVIEW_PENDING/);
  await as("authenticated", b);
  await mustFail(`select horsegpt.upload_save($1)`, [up], /HG_NOT_OWNER/);
  await as("authenticated", a);
  const n = (await db.query(`select horsegpt.upload_save($1) n`, [up])).rows[0].n;
  assert(n === 3, `facts ${n}`);
  const src = await db.query(`select field, value, source_kind, file_name, page, quote, confidence::float c, confirmed_by_me
    from horsegpt.fact_sources('animal', $1) order by field`, [h]);
  assert(src.rowCount === 3 && src.rows.every((r) => r.source_kind === "upload" && r.file_name === "paper.jpg" && r.page === 1 && r.confirmed_by_me), JSON.stringify(src.rows));
  assert(src.rows.find((r) => r.field === "horse.reg_no").quote === "6013271", "quote");
  const u = await db.query(`select status, saved_at is not null s from horsegpt.uploads where id = $1`, [up]);
  assert(u.rows[0].status === "saved" && u.rows[0].s, "not saved");
  const skipped = await db.query(`select decision from horsegpt.upload_fields where upload_id = $1 and field = 'sire.sire'`, [up]);
  assert(skipped.rows[0].decision === "skipped", "unknown line was confirmed");
  await mustFail(`select horsegpt.upload_save($1)`, [up], /HG_NOT_READY/);
  await mustFail(`select horsegpt.upload_reread($1)`, [up], /HG_NOT_READY/);
  await as("authenticated", b);
  assert((await db.query(`select 1 from horsegpt.fact_sources('animal', $1)`, [h])).rowCount === 0, "B sees private facts");
  await mustFail(`insert into horsegpt.facts (subject_kind, subject_id, field, value, source_kind) values ('animal', $1, 'x', 'y', 'user')`, [h], /permission denied/);
});
await check("save: a membership card becomes an owner-only membership; memberships table is owner-only", async () => {
  await asOwner();
  await clearQueue();
  const a = await member();
  const b = await member();
  const { up } = await readPaper(a, { result: { kind: "membership_card", fields: [
    { field: "membership.association", value: "NBHA", confidence: 0.99 },
    { field: "membership.member_no", value: "NB-445566", confidence: 0.95 },
    { field: "membership.expires_on", value: "2027-03-31", confidence: 0.9 },
  ] } });
  await as("authenticated", a);
  await db.query(`select horsegpt.upload_save($1)`, [up]);
  const m = await db.query(`select association, member_no, expires_on::text e from horsegpt.memberships`);
  assert(m.rowCount === 1 && m.rows[0].association === "NBHA" && m.rows[0].member_no === "NB-445566" && m.rows[0].e === "2027-03-31", JSON.stringify(m.rows));
  const links = await db.query(`select target_kind, action from horsegpt.upload_links where upload_id = $1`, [up]);
  assert(links.rowCount === 1 && links.rows[0].target_kind === "membership", "membership not linked");
  await db.query(`insert into horsegpt.memberships (association, level) values ('WPRA', 'Permit')`);
  await as("authenticated", b);
  assert((await db.query(`select 1 from horsegpt.memberships`)).rowCount === 0, "B sees A's memberships");
  assert((await db.query(`update horsegpt.memberships set level = 'x'`)).rowCount === 0, "B edits memberships");
  await mustFail(`insert into horsegpt.memberships (owner_id, association) values ($1, 'AQHA')`, [a], /row-level security/);
  await mustFail(`insert into horsegpt.memberships (association, upload_id) values ('AQHA', $1)`, [up], /row-level security/);
});
await check("undo: removes facts, the horse and membership it created; keeps a horse another upload also uses", async () => {
  await asOwner();
  await clearQueue();
  const a = await member();
  const { up } = await readPaper(a);
  const created = await horse(a, "SAMPLE NOBLE GROVE", "private");
  const shared = await horse(a, "MORNING MESA", "private");
  const second = await addUpload(a);
  await as("authenticated", a);
  await db.query(`select horsegpt.upload_field_match($1, 'animal', $2)`, [await fieldId(up, "horse.reg_no"), created]);
  await as("authenticated", a);
  await db.query(`select horsegpt.upload_link_record($1, 'animal', $2, 'created')`, [up, created]);
  await db.query(`select horsegpt.upload_link_record($1, 'animal', $2, 'created')`, [up, shared]);
  await db.query(`select horsegpt.upload_link_record($1, 'event', gen_random_uuid(), 'created', 'OAK World Champ Fut')`, [up]);
  // screen gaps (Dec 16): a file still queued or being read can be linked too
  assert((await db.query(`select status from horsegpt.uploads where id = $1`, [second])).rows[0].status === "queued", "second not queued");
  await db.query(`select horsegpt.upload_link_record($1, 'animal', $2, 'linked')`, [second, shared]);
  await asOwner();
  await db.query(`update horsegpt.uploads set animal_id = $1 where id = $2`, [shared, second]);
  await as("authenticated", a);
  await db.query(`select horsegpt.upload_save($1)`, [up]);
  assert((await db.query(`select 1 from horsegpt.facts where upload_id = $1`, [up])).rowCount === 1, "fact not saved");
  await asOwner();
  const b = await member();
  await as("authenticated", b);
  await mustFail(`select * from horsegpt.upload_undo($1)`, [up], /HG_NOT_OWNER/);
  await as("authenticated", a);
  const r = await db.query(`select target_kind, target_id, removed from horsegpt.upload_undo($1) order by target_kind`, [up]);
  const byId = Object.fromEntries(r.rows.map((x) => [x.target_id, x.removed]));
  assert(byId[created] === true && byId[shared] === false && r.rows.find((x) => x.target_kind === "event").removed === false, JSON.stringify(r.rows));
  assert((await db.query(`select 1 from horsegpt.animals where id = $1`, [created])).rowCount === 0, "created horse kept");
  assert((await db.query(`select 1 from horsegpt.animals where id = $1`, [shared])).rowCount === 1, "shared horse removed");
  assert((await db.query(`select 1 from horsegpt.facts where upload_id = $1`, [up])).rowCount === 0, "facts kept");
  assert((await db.query(`select status from horsegpt.uploads where id = $1`, [up])).rows[0].status === "undone", "not undone");
  await mustFail(`select * from horsegpt.upload_undo($1)`, [up], /HG_NOT_OWNER/);
});
await check("undo then the same file again: read fresh, not reported as a duplicate", async () => {
  await asOwner();
  await clearQueue();
  const a = await member();
  const s = sha("redo");
  const { up } = await readPaper(a, { sha: s });
  await as("authenticated", a);
  await db.query(`select * from horsegpt.upload_undo($1)`, [up]);
  const again = await db.query(`select * from horsegpt.upload_create($1, 'image/jpeg', 10, $2)`, [`${a}/redo2.jpg`, s]);
  assert(again.rows[0].duplicate === false && again.rows[0].upload_id === up, JSON.stringify(again.rows[0]));
  assert((await db.query(`select status from horsegpt.uploads where id = $1`, [up])).rows[0].status === "queued", "not queued");
});
await check("read again with a stronger model: new job, earlier unreviewed lines replaced, decided lines kept; 20 a day", async () => {
  await asOwner();
  await clearQueue();
  const a = await member();
  const { up } = await readPaper(a);
  await as("authenticated", a);
  await db.query(`select horsegpt.upload_field_decide($1, 'confirmed')`, [await fieldId(up, "horse.reg_no")]);
  await as("authenticated", a);
  await mustFail(`select horsegpt.upload_reread($1, 'bad model!')`, [up], /HG_BAD_MODEL/);
  const job = (await db.query(`select horsegpt.upload_reread($1, 'gemini-2.5-pro') id`, [up])).rows[0].id;
  await mustFail(`select horsegpt.upload_reread($1)`, [up], /HG_NOT_READY/);
  const c = await claim();
  assert(c.job_id === job && c.model === "gemini-2.5-pro", JSON.stringify(c));
  await complete(c.job_id, paperResult());
  await as("authenticated", a);
  const f = await db.query(`select decision, count(*)::int n from horsegpt.upload_fields where upload_id = $1 group by 1 order by 1`, [up]);
  const m = Object.fromEntries(f.rows.map((r) => [r.decision, r.n]));
  assert(m.confirmed === 1 && m.replaced === 3 && m.pending === 4, JSON.stringify(m));
  await asOwner();
  await db.query(`insert into horsegpt.upload_log (upload_id, step) select $1, 'reread' from generate_series(1, 20)`, [up]);
  await as("authenticated", a);
  await mustFail(`select horsegpt.upload_reread($1)`, [up], /HG_REREAD_LIMIT/);
});
await check("sharing with a member is time-limited and can be turned off", async () => {
  await asOwner();
  await clearQueue();
  const a = await member();
  const b = await member();
  const c = await member();
  const { up } = await readPaper(a);
  await as("authenticated", a);
  await mustFail(`select horsegpt.upload_share_member($1, $2, 0)`, [up, b], /HG_BAD_DAYS/);
  await mustFail(`select horsegpt.upload_share_member($1, $2, 7)`, [up, a], /HG_NOT_FOUND/);
  const share = (await db.query(`select horsegpt.upload_share_member($1, $2, 7) id`, [up, b])).rows[0].id;
  await as("authenticated", c);
  await mustFail(`select horsegpt.upload_share_member($1, $2, 7)`, [up, c], /HG_NOT_OWNER/);
  assert((await db.query(`select 1 from horsegpt.uploads where id = $1`, [up])).rowCount === 0, "C sees it");
  await as("authenticated", b);
  assert((await db.query(`select 1 from horsegpt.uploads where id = $1`, [up])).rowCount === 1, "B cannot see shared upload");
  assert((await db.query(`select 1 from horsegpt.upload_fields where upload_id = $1`, [up])).rowCount === 4, "B cannot see fields");
  assert((await db.query(`select * from horsegpt.shared_with_me()`)).rowCount === 1, "shared_with_me");
  assert((await db.query(`update horsegpt.uploads set title = 'mine' where id = $1`, [up])).rowCount === 0, "B edits shared upload");
  await mustFail(`select horsegpt.upload_field_decide($1, 'confirmed')`, [await fieldId(up, "horse.reg_no")], /HG_NOT_OWNER/);
  await asOwner();
  await db.query(`update horsegpt.upload_shares set expires_at = now() - interval '1 minute' where id = $1`, [share]);
  await as("authenticated", b);
  assert((await db.query(`select 1 from horsegpt.uploads where id = $1`, [up])).rowCount === 0, "expired share still open");
  await as("authenticated", a);
  await db.query(`select horsegpt.upload_share_member($1, $2, 7)`, [up, b]);
  await db.query(`select horsegpt.upload_unshare($1)`, [share]);
  await as("authenticated", b);
  assert((await db.query(`select 1 from horsegpt.uploads where id = $1`, [up])).rowCount === 0, "unshared still open");
  await mustFail(`select horsegpt.upload_unshare($1)`, [share], /HG_NOT_FOUND/);
});
await check("sharing with a vet by link: token shown once, checked only by the server, expires and can be revoked", async () => {
  await asOwner();
  const a = await member();
  const up = await addUpload(a, { name: "coggins.pdf", mime: "application/pdf", ext: "pdf" });
  await as("authenticated", a);
  await mustFail(`select * from horsegpt.upload_share_link($1, 31)`, [up], /HG_BAD_DAYS/);
  const l = (await db.query(`select * from horsegpt.upload_share_link($1, 7, 'Dr. Vet')`, [up])).rows[0];
  assert(l.token.length >= 30, "short token");
  const stored = await db.query(`select token_hash from horsegpt.upload_shares where id = $1`, [l.share_id]);
  assert(stored.rows[0].token_hash !== l.token && !JSON.stringify(stored.rows).includes(l.token), "token stored in clear");
  await as("service_role", null);
  const r = await db.query(`select * from horsegpt.record_share_resolve($1)`, [l.token]);
  assert(r.rowCount === 1 && r.rows[0].file_name === "coggins.pdf" && r.rows[0].file_path.startsWith(a), JSON.stringify(r.rows));
  assert((await db.query(`select * from horsegpt.record_share_resolve('not-a-token')`)).rowCount === 0, "bad token opened");
  await as("authenticated", a);
  const opened = await db.query(`select open_count from horsegpt.upload_shares where id = $1`, [l.share_id]);
  assert(opened.rows[0].open_count === 1, "open not counted");
  await db.query(`select horsegpt.upload_unshare($1)`, [l.share_id]);
  await as("service_role", null);
  assert((await db.query(`select * from horsegpt.record_share_resolve($1)`, [l.token])).rowCount === 0, "revoked link opened");
});
await check("visibility: members see 'all members' uploads, not 'team' (until the barn hook) or private; blocked owners hidden", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const pub = await addUpload(a, { visibility: "members" });
  const team = await addUpload(a, { visibility: "team" });
  await addUpload(a, { visibility: "private" });
  await asOwner();
  // A real barn page (barn_id is a foreign key to profiles since the database audit fixes).
  const barn = (await db.query(`insert into horsegpt.profiles (kind, slug, name) values ('business', $1, 'Test Barn') returning id`, ["barn-" + randomUUID().slice(0, 8)])).rows[0].id;
  await db.query(`update horsegpt.uploads set barn_id = $2 where id = $1`, [team, barn]);
  await as("authenticated", b);
  const seen = await db.query(`select id from horsegpt.uploads`);
  assert(seen.rowCount === 1 && seen.rows[0].id === pub, JSON.stringify(seen.rows));
  assert((await db.query(`select 1 from storage.objects where bucket_id = 'records'`)).rowCount === 1, "file of members upload");
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [a]);
  assert((await db.query(`select 1 from horsegpt.uploads`)).rowCount === 0, "blocked owner still shown");
});
await check("youth: tagging a youth rider page makes the file private and it cannot be shown to all members", async () => {
  await asOwner();
  const a = await member();
  const up = await addUpload(a, { mime: "video/mp4", ext: "mp4", visibility: "members" });
  await as("authenticated", a);
  const kid = (await db.query(`insert into horsegpt.profiles (kind, slug, name, is_minor) values ('rider', 'rider-ab12', 'T. P.', true) returning id`)).rows[0].id;
  await db.query(`insert into horsegpt.upload_tags (upload_id, target_kind, target_id, confirmed) values ($1, 'profile', $2, true)`, [up, kid]);
  assert((await db.query(`select visibility from horsegpt.uploads where id = $1`, [up])).rows[0].visibility === "private", "still members");
  await mustFail(`update horsegpt.uploads set visibility = 'members' where id = $1`, [up], /HG_MINOR_PRIVATE/);
  await db.query(`update horsegpt.uploads set visibility = 'team' where id = $1`, [up]);
});
await check("tags: owner adds and confirms; others cannot; main photo only by the horse's owner", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const up = await addUpload(a, { visibility: "members" });
  const mine = await horse(a, "Dash");
  const theirs = await horse(b, "Rio");
  await as("authenticated", a);
  const t = (await db.query(`insert into horsegpt.upload_tags (upload_id, target_kind, target_id, suggested_by_ai) values ($1, 'animal', $2, true) returning id`, [up, mine])).rows[0].id;
  await db.query(`update horsegpt.upload_tags set confirmed = true, is_main_photo = true where id = $1`, [t]);
  await mustFail(`insert into horsegpt.upload_tags (upload_id, target_kind, target_id, is_main_photo, confirmed) values ($1, 'animal', $2, true, true)`, [up, theirs], /HG_NOT_OWNER/);
  await mustFail(`insert into horsegpt.upload_tags (upload_id, target_kind) values ($1, 'date')`, [up], /upload_tags_shape/);
  await as("authenticated", b);
  assert((await db.query(`select 1 from horsegpt.upload_tags where upload_id = $1`, [up])).rowCount === 1, "B cannot read tags of a members upload");
  await mustFail(`insert into horsegpt.upload_tags (upload_id, target_kind, target_id) values ($1, 'animal', $2)`, [up, theirs], /row-level security/);
  assert((await db.query(`update horsegpt.upload_tags set confirmed = false where id = $1`, [t])).rowCount === 0, "B changed tag");
  assert((await db.query(`delete from horsegpt.upload_tags where id = $1`, [t])).rowCount === 0, "B deleted tag");
});
await check("facts: sources that disagree are both kept as disputed; the horse's owner picks; others cannot", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const h = await horse(a, "SAMPLE EMBER CREEK", "members");
  await as("authenticated", a);
  const f1 = (await db.query(`select horsegpt.fact_add('animal', $1, 'foal_year', '1991', 'user', null, 'paper says 1991') id`, [h])).rows[0].id;
  await as("authenticated", b);
  await mustFail(`select horsegpt.fact_add('animal', $1, 'foal_year', '1990', 'web')`, [h], /facts_web_has_link/);
  await mustFail(`select horsegpt.fact_add('animal', $1, 'foal_year', '1990', 'registry')`, [h], /HG_BAD_SOURCE/);
  const f2 = (await db.query(`select horsegpt.fact_add('animal', $1, 'foal_year', '1990', 'web', 'https://example.test/stallion', 'Foaled 1990') id`, [h])).rows[0].id;
  await db.query(`update horsegpt.facts set visibility = 'members' where id = $1`, [f2]);
  await mustFail(`select horsegpt.fact_pick($1)`, [f2], /HG_NOT_OWNER/);
  await mustFail(`select horsegpt.fact_add('animal', $1, 'money.card_number', '4111111111111111')`, [h], /HG_SENSITIVE/);
  await as("authenticated", a);
  const st = await db.query(`select fact_id, status from horsegpt.fact_sources('animal', $1, 'foal_year')`, [h]);
  assert(st.rowCount === 2 && st.rows.every((r) => r.status === "disputed"), JSON.stringify(st.rows));
  await db.query(`select horsegpt.fact_pick($1)`, [f2]);
  const after = Object.fromEntries((await db.query(`select id, status from horsegpt.facts where id = any($1)`, [[f1, f2]])).rows.map((r) => [r.id, r.status]));
  assert(after[f2] === "current" && after[f1] === "not_chosen", JSON.stringify(after));
  assert((await db.query(`delete from horsegpt.facts where id = $1`, [f2])).rowCount === 0, "A deleted B's fact");
  await as("authenticated", b);
  assert((await db.query(`select 1 from horsegpt.facts where id = $1`, [f1])).rowCount === 0, "B sees A's private fact");
});
await check("templates and record types: members read; only admins change them", async () => {
  await asOwner();
  const a = await member();
  const boss = await admin();
  await as("authenticated", a);
  const n = await db.query(`select count(*)::int n from horsegpt.record_types`);
  assert(n.rows[0].n >= 20, "record types missing");
  const t = await db.query(`select name from horsegpt.format_profiles where record_type = 'earnings_report'`);
  assert(t.rowCount === 1, "earnings template missing");
  await mustFail(`insert into horsegpt.format_profiles (record_type, name) values ('coggins', 'Fake')`, [], /row-level security/);
  assert((await db.query(`update horsegpt.format_profiles set active = false`)).rowCount === 0, "member changed templates");
  await mustFail(`insert into horsegpt.record_types (code, label, grp) values ('fake_kind', 'Fake', 'other')`, [], /row-level security/);
  await as("authenticated", boss);
  await db.query(`insert into horsegpt.format_profiles (record_type, name, fields) values ('dna_report', 'UC Davis DNA results', '[{"field":"dna.case_no"}]')`);
  await db.query(`update horsegpt.format_profiles set active = false where name = 'UC Davis DNA results'`);
  await as("authenticated", a);
  assert((await db.query(`select 1 from horsegpt.format_profiles where name = 'UC Davis DNA results'`)).rowCount === 0, "inactive template shown");
});

await finish();
