// Uploads and records: row-level security, review flow and reading-queue tests, run AS the signed-in role
// ("authenticated" with a JWT subject) or as service_role where a worker is meant to run. The old extract-upload
// edge function (direct Gemini calls, no usage ledger) was retired Dec 19, 2026 on Kinnon's yes: uploads are read only
// through core/ai. The reading-queue functions stay in the database until the history cleanup decides them.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_uploads_1.mjs
// Part 1.
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, assert, member, admin, sha, addUpload, claim, complete, paperResult, readPaper, fieldId, horse, clearQueue } from "./harness/uploads-helpers.mjs";

// ===========================================================================
// database
// ===========================================================================
await check("signed-out visitors get nothing: no tables, no functions, no record files", async () => {
  await as("anon", null);
  for (const t of ["record_types", "format_profiles", "uploads", "extraction_jobs", "upload_fields", "upload_links",
    "upload_tags", "upload_shares", "facts", "memberships", "field_corrections", "upload_log"]) {
    await mustFail(`select 1 from horsegpt.${t} limit 1`, [], /permission denied/);
  }
  await mustFail(`select * from horsegpt.upload_create('x', 'image/jpeg', 1, $1)`, [sha("a")], /permission denied/);
  await mustFail(`select * from horsegpt.record_share_resolve('x')`, [], /permission denied/);
  await mustFail(`select * from horsegpt.extraction_claim_next('x')`, [], /permission denied/);
  await mustFail(`select * from horsegpt.my_uploads()`, [], /permission denied/);
  await asOwner();
  const bk = await db.query(`select public, file_size_limit from storage.buckets where id = 'records'`);
  assert(bk.rows[0].public === false && Number(bk.rows[0].file_size_limit) === 524288000, "bucket not private or wrong limit");
});
await check("upload: owner registers a file, it is queued; another member cannot see, change or delete it", async () => {
  await asOwner();
  await clearQueue();
  const a = await member();
  const b = await member();
  const up = await addUpload(a, { kind: "registration_certificate" });
  await as("authenticated", a);
  const mine = await db.query(`select status, visibility from horsegpt.uploads where id = $1`, [up]);
  assert(mine.rows[0].status === "queued" && mine.rows[0].visibility === "private", JSON.stringify(mine.rows[0]));
  const jobs = await db.query(`select status from horsegpt.extraction_jobs where upload_id = $1`, [up]);
  assert(jobs.rowCount === 1 && jobs.rows[0].status === "queued", "no job");
  const list = await db.query(`select status, kind from horsegpt.my_uploads()`);
  assert(list.rowCount === 1 && list.rows[0].kind === "registration_certificate", "my_uploads");
  await as("authenticated", b);
  assert((await db.query(`select 1 from horsegpt.uploads where id = $1`, [up])).rowCount === 0, "B sees A's upload");
  assert((await db.query(`select 1 from horsegpt.extraction_jobs where upload_id = $1`, [up])).rowCount === 0, "B sees job");
  assert((await db.query(`update horsegpt.uploads set title = 'x' where id = $1`, [up])).rowCount === 0, "B edited");
  assert((await db.query(`delete from horsegpt.uploads where id = $1`, [up])).rowCount === 0, "B deleted");
  assert((await db.query(`select 1 from storage.objects where bucket_id = 'records' and name like $1`, [a + "/%"])).rowCount === 0, "B sees file");
  await as("authenticated", a);
  await mustFail(`update horsegpt.uploads set status = 'saved' where id = $1`, [up], /permission denied/);
  await mustFail(`insert into horsegpt.uploads (file_path, mime_type, size_bytes, file_sha256) values ($1, 'image/jpeg', 1, $2)`,
    [`${a}/x.jpg`, sha("z")], /permission denied/);
  assert((await db.query(`update horsegpt.uploads set title = 'Sample Noble Grove papers' where id = $1`, [up])).rowCount === 1, "owner edit");
});
await check("upload: refused in someone else's folder, wrong file kind, too big, unknown kind", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  await as("authenticated", a);
  await mustFail(`insert into storage.objects (bucket_id, name, owner) values ('records', $1, $2)`, [`${b}/x.jpg`, a], /row-level security/);
  await mustFail(`select * from horsegpt.upload_create($1, 'image/jpeg', 10, $2)`, [`${b}/x.jpg`, sha("1")], /uploads_file_path_check|check constraint/);
  await mustFail(`select * from horsegpt.upload_create($1, 'application/x-msdownload', 10, $2)`, [`${a}/x.exe`, sha("2")], /check constraint/);
  await mustFail(`select * from horsegpt.upload_create($1, 'application/pdf', 26214401, $2)`, [`${a}/x.pdf`, sha("3")], /uploads_size_by_kind/);
  await db.query(`select * from horsegpt.upload_create($1, 'video/mp4', 400000000, $2)`, [`${a}/run.mp4`, sha("4")]);
  await mustFail(`select * from horsegpt.upload_create($1, 'image/jpeg', 10, $2, 'x', 'selfie')`, [`${a}/y.jpg`, sha("5")], /HG_BAD_KIND/);
});
await check("upload: same file twice is caught by its fingerprint and nothing new is queued", async () => {
  await asOwner();
  const a = await member();
  const s = sha("same file");
  const up = await addUpload(a, { sha: s });
  await asOwner();
  const b = await member();
  await as("authenticated", a);
  const d = await db.query(`select * from horsegpt.upload_find_duplicate($1)`, [s]);
  assert(d.rowCount === 1 && d.rows[0].upload_id === up, "find_duplicate");
  const again = await db.query(`select * from horsegpt.upload_create($1, 'image/jpeg', 10, $2)`, [`${a}/again.jpg`, s]);
  assert(again.rows[0].duplicate === true && again.rows[0].upload_id === up, JSON.stringify(again.rows[0]));
  const jobs = await db.query(`select count(*)::int n from horsegpt.extraction_jobs where upload_id = $1`, [up]);
  assert(jobs.rows[0].n === 1, "second job queued");
  await as("authenticated", b);
  const other = await db.query(`select * from horsegpt.upload_find_duplicate($1)`, [s]);
  assert(other.rowCount === 0, "B learns A has the file");
});
await check("upload: 200 files a day, then refused", async () => {
  await asOwner();
  const a = await member();
  await db.query(`insert into horsegpt.uploads (owner_id, file_path, mime_type, size_bytes, file_sha256)
    select $1::uuid, $1::text || '/' || g || '.jpg', 'image/jpeg', 10, encode(extensions.digest(g::text, 'sha256'), 'hex')
    from generate_series(1, 200) g`, [a]);
  await as("authenticated", a);
  await mustFail(`select * from horsegpt.upload_create($1, 'image/jpeg', 10, $2)`, [`${a}/201.jpg`, sha("201")], /HG_UPLOAD_LIMIT/);
});
await check("storage: owner reads own record files; others only once the upload is shared or shown to members", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const up = await addUpload(a);
  await as("authenticated", b);
  assert((await db.query(`select 1 from storage.objects where bucket_id = 'records'`)).rowCount === 0, "B sees file");
  await as("authenticated", a);
  assert((await db.query(`select 1 from storage.objects where bucket_id = 'records'`)).rowCount === 1, "A cannot see own file");
  await db.query(`select horsegpt.upload_share_member($1, $2, 3)`, [up, b]);
  await as("authenticated", b);
  assert((await db.query(`select 1 from storage.objects where bucket_id = 'records'`)).rowCount === 1, "share did not open file");
  assert((await db.query(`delete from storage.objects where bucket_id = 'records'`)).rowCount === 0, "B deleted A's file");
});
await check("worker functions are for the service key only", async () => {
  await asOwner();
  const a = await member();
  const boss = await admin();
  for (const uid of [a, boss]) {
    await as("authenticated", uid);
    await mustFail(`select * from horsegpt.extraction_claim_next('x')`, [], /permission denied/);
    await mustFail(`select horsegpt.extraction_complete(gen_random_uuid(), '{}')`, [], /permission denied/);
    await mustFail(`select horsegpt.extraction_fail(gen_random_uuid(), 'x')`, [], /permission denied/);
    await mustFail(`select * from horsegpt.record_share_resolve('x')`, [], /permission denied/);
    await mustFail(`select horsegpt.extraction_kick()`, [], /permission denied/);
  }
  await as("service_role", null);
  await mustFail(`select horsegpt.extraction_complete(gen_random_uuid(), '{}')`, [], /HG_JOB_NOT_RUNNING/);
});
await check("reading: claim, write fields (card numbers blanked, microchip kept), status Needs your review", async () => {
  await asOwner();
  await clearQueue();
  const a = await member();
  const up = await addUpload(a);
  const c = await claim();
  assert(c.upload_id === up && c.attempt === 1 && Array.isArray(c.templates) && c.templates.length >= 8, JSON.stringify(c).slice(0, 200));
  assert(c.templates.some((t) => t.name === "AQHA Certificate of Registration"), "AQHA template missing");
  await as("authenticated", a);
  assert((await db.query(`select status from horsegpt.uploads where id = $1`, [up])).rows[0].status === "reading", "not reading");
  assert((await claim()) === undefined, "same job claimed twice");
  const n = await complete(c.job_id, paperResult([
    { field: "money.note", grp: "money", value: "Paid by card 4111-1111-1111-1111", quote: "4111-1111-1111-1111" },
    { field: "money.bank_account_number", grp: "money", value: "000123456789", quote: "000123456789" },
    { field: "horse.microchip", grp: "horse", value: "985112003456789" },
  ]));
  assert(n === 7, `fields ${n}`);
  await as("authenticated", a);
  const u = await db.query(`select status, kind_detected, template_id is not null t from horsegpt.uploads where id = $1`, [up]);
  assert(u.rows[0].status === "needs_review" && u.rows[0].kind_detected === "registration_certificate" && u.rows[0].t, JSON.stringify(u.rows[0]));
  const f = await db.query(`select field, value, quote, is_unknown, redacted from horsegpt.upload_fields where upload_id = $1 order by seq`, [up]);
  const by = Object.fromEntries(f.rows.map((r) => [r.field, r]));
  assert(by["money.note"].value === "Paid by card [number removed]" && by["money.note"].redacted, "card kept");
  assert(by["money.bank_account_number"].value === null && by["money.bank_account_number"].quote === null, "bank kept");
  assert(by["horse.microchip"].value === "985112003456789", "microchip removed");
  assert(by["sire.sire"].is_unknown === true && by["sire.sire"].value === null, "unknown guessed");
  const tags = await db.query(`select tag_date::text d, suggested_by_ai, confirmed from horsegpt.upload_tags where upload_id = $1`, [up]);
  assert(tags.rowCount === 1 && tags.rows[0].d === "2019-04-07" && tags.rows[0].suggested_by_ai && !tags.rows[0].confirmed, "tag");
  const j = await db.query(`select status from horsegpt.extraction_jobs where upload_id = $1`, [up]);
  assert(j.rows[0].status === "needs_review", "job status");
  const all = await db.query(`select string_agg(coalesce(value,'') || coalesce(quote,''), ' ') s from horsegpt.upload_fields`);
  assert(!/4111/.test(all.rows[0].s), "card number stored somewhere");
});
await check("reading: a blurry photo asks for a retake", async () => {
  await asOwner();
  await clearQueue();
  const a = await member();
  const { up } = await readPaper(a, { result: { kind: "registration_certificate", retake_tip: "Lay the paper flat, fill the screen", fields: [] } });
  await as("authenticated", a);
  const u = await db.query(`select status, retake_tip from horsegpt.uploads where id = $1`, [up]);
  assert(u.rows[0].status === "needs_retake" && /flat/.test(u.rows[0].retake_tip), JSON.stringify(u.rows[0]));
  const job = await db.query(`select horsegpt.upload_reread($1) id`, [up]);
  assert(job.rows[0].id, "reread after retake");
});
await check("reading: failures retry later, then Couldn't read; admins see the failed list, members do not", async () => {
  await asOwner();
  await clearQueue();
  const a = await member();
  const boss = await admin();
  const up = await addUpload(a);
  let c = await claim();
  await as("service_role", null);
  const s1 = (await db.query(`select horsegpt.extraction_fail($1, 'model call failed: 503') s`, [c.job_id])).rows[0].s;
  assert(s1 === "queued", s1);
  assert((await claim()) === undefined, "retried before its wait");
  await asOwner();
  await db.query(`update horsegpt.extraction_jobs set run_after = now() where id = $1`, [c.job_id]);
  c = await claim();
  assert(c.attempt === 2, `attempt ${c.attempt}`);
  await as("service_role", null);
  const s2 = (await db.query(`select horsegpt.extraction_fail($1, 'file is missing from storage', false) s`, [c.job_id])).rows[0].s;
  assert(s2 === "failed", s2);
  await as("authenticated", a);
  assert((await db.query(`select status from horsegpt.uploads where id = $1`, [up])).rows[0].status === "failed", "upload not failed");
  await mustFail(`select * from horsegpt.admin_failed_uploads()`, [], /Only an admin/);
  assert((await db.query(`select 1 from horsegpt.upload_log`)).rowCount === 0, "member reads the log");
  await as("authenticated", boss);
  const fl = await db.query(`select upload_id, error, attempts from horsegpt.admin_failed_uploads()`);
  assert(fl.rows.some((r) => r.upload_id === up && /missing/.test(r.error) && r.attempts === 2), JSON.stringify(fl.rows));
  const log = await db.query(`select step from horsegpt.upload_log where upload_id = $1 order by id`, [up]);
  assert(log.rows.map((r) => r.step).join(",") === "created,claimed,failed,claimed,failed", log.rows.map((r) => r.step).join(","));
  assert((await db.query(`select 1 from horsegpt.uploads where id = $1`, [up])).rowCount === 0, "admin sees the private paper");
});
await check("reading: a job stuck running for 15 minutes goes back in the queue", async () => {
  await asOwner();
  await clearQueue();
  const a = await member();
  await addUpload(a);
  const c = await claim();
  await asOwner();
  await db.query(`update horsegpt.extraction_jobs set started_at = now() - interval '20 minutes' where id = $1`, [c.job_id]);
  const again = await claim();
  assert(again && again.job_id === c.job_id && again.attempt === 2, JSON.stringify(again));
});
await check("review: owner confirms, fixes (fix logged for admins) and skips; others cannot; unknown cannot be confirmed", async () => {
  await asOwner();
  await clearQueue();
  const a = await member();
  const b = await member();
  const boss = await admin();
  const { up } = await readPaper(a);
  const color = await fieldId(up, "horse.color");
  const reg = await fieldId(up, "horse.reg_no");
  const unk = await fieldId(up, "sire.sire");
  await as("authenticated", b);
  assert((await db.query(`select 1 from horsegpt.upload_fields where upload_id = $1`, [up])).rowCount === 0, "B sees fields");
  await mustFail(`select horsegpt.upload_field_decide($1, 'confirmed')`, [color], /HG_NOT_OWNER/);
  await as("authenticated", a);
  await mustFail(`select horsegpt.upload_field_decide($1, 'confirmed')`, [unk], /HG_UNKNOWN/);
  await mustFail(`select horsegpt.upload_field_decide($1, 'fixed', '  ')`, [color], /HG_NO_VALUE/);
  await mustFail(`select horsegpt.upload_field_decide($1, 'maybe')`, [color], /HG_BAD_DECISION/);
  await db.query(`select horsegpt.upload_field_decide($1, 'fixed', 'Bay Roan')`, [color]);
  await db.query(`select horsegpt.upload_field_decide($1, 'confirmed')`, [reg]);
  await db.query(`select horsegpt.upload_field_decide($1, 'skipped')`, [unk]);
  const f = await db.query(`select field, decision, fixed_value from horsegpt.upload_fields where id = any($1) order by field`, [[color, reg, unk]]);
  assert(f.rows.map((r) => r.decision).join(",") === "fixed,confirmed,skipped" && f.rows[0].fixed_value === "Bay Roan", JSON.stringify(f.rows));
  assert((await db.query(`select 1 from horsegpt.field_corrections`)).rowCount === 0, "member reads corrections");
  await mustFail(`update horsegpt.upload_fields set decision = 'confirmed' where id = $1`, [color], /permission denied/);
  await as("authenticated", boss);
  const corr = await db.query(`select field, read_value, fixed_value, template_id is not null t from horsegpt.field_corrections where upload_id = $1`, [up]);
  assert(corr.rowCount === 1 && corr.rows[0].read_value === "Bay" && corr.rows[0].fixed_value === "Bay Roan" && corr.rows[0].t, JSON.stringify(corr.rows));
  assert((await db.query(`update horsegpt.field_corrections set status = 'applied', reviewed_by = $1, reviewed_at = now()`, [boss])).rowCount === 1, "admin review");
});
await check("review: 'Same horse?' match to the member's or a members-visible horse; a private horse of someone else is refused", async () => {
  await asOwner();
  await clearQueue();
  const a = await member();
  const b = await member();
  const { up } = await readPaper(a);
  const name = await fieldId(up, "horse.registered_name");
  const hidden = await horse(b, "Secret Mare", "private");
  const open = await horse(b, "Morning Mesa", "members");
  await as("authenticated", a);
  await mustFail(`select horsegpt.upload_field_match($1, 'animal', $2, 0.9)`, [name, hidden], /HG_NOT_FOUND/);
  await db.query(`select horsegpt.upload_field_match($1, 'animal', $2, 0.7)`, [name, open]);
  await db.query(`select horsegpt.upload_field_match($1, 'animal', null)`, [name]);
  const r = await db.query(`select target_id from horsegpt.upload_fields where id = $1`, [name]);
  assert(r.rows[0].target_id === null, "none-of-these not cleared");
  await as("authenticated", b);
  await mustFail(`select horsegpt.upload_field_match($1, 'animal', $2)`, [name, open], /HG_NOT_OWNER/);
});

await finish();
