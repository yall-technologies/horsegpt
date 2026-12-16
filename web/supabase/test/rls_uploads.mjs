// Uploads and records: row-level security, review flow and reading-queue tests, run AS the signed-in role
// ("authenticated" with a JWT subject) or as service_role where the worker is meant to run. Also unit-tests
// the pure parts of the extract-upload edge function, and drives the function end to end with a fake
// network that routes its calls into this database.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_uploads.mjs
import pg from "pg";
import { existsSync, readFileSync } from "node:fs";
import { randomUUID, createHash } from "node:crypto";
import * as ex from "../functions/extract-upload/index.ts";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
async function check(name, fn) {
  await db.query("begin");
  try {
    await fn();
    passed++;
    console.log("ok   -", name);
  } catch (e) {
    failures.push(name);
    console.log("FAIL -", name, "\n      ", e.message);
  } finally {
    await db.query("rollback");
  }
}
async function unit(name, fn) {
  try {
    await fn();
    passed++;
    console.log("ok   -", name);
  } catch (e) {
    failures.push(name);
    console.log("FAIL -", name, "\n      ", e.message);
  }
}
async function as(role, uid) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}
async function asOwner() {
  await db.query("reset role");
}
async function mustFail(sql, params, pattern) {
  await db.query("savepoint s");
  try {
    await db.query(sql, params);
  } catch (e) {
    await db.query("rollback to savepoint s");
    if (pattern && !pattern.test(e.message)) throw new Error(`failed for the wrong reason: ${e.message}`);
    return;
  }
  throw new Error(`expected failure but it worked: ${sql}`);
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function makeInvite(email) {
  const r = await db.query(
    `insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  return r.rows[0].code;
}
async function signUp(code, email) {
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
async function member() {
  const email = `${randomUUID()}@example.test`;
  return signUp(await makeInvite(email), email);
}
async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
const sha = (s) => createHash("sha256").update(s).digest("hex");
// As the given member: put a file in storage and register it. Returns the upload id.
async function addUpload(uid, opts = {}) {
  await as("authenticated", uid);
  const path = `${uid}/${randomUUID()}.${opts.ext ?? "jpg"}`;
  await db.query(`insert into storage.objects (bucket_id, name, owner) values ('records', $1, $2)`, [path, uid]);
  const r = await db.query(
    `select * from horsegpt.upload_create($1, $2, $3, $4, $5, $6, $7, $8)`,
    [path, opts.mime ?? "image/jpeg", opts.size ?? 1000, opts.sha ?? sha(randomUUID()), opts.name ?? "paper.jpg",
      opts.kind ?? null, opts.animal ?? null, opts.visibility ?? "private"]);
  return r.rows[0].upload_id;
}
async function claim() {
  await as("service_role", null);
  return (await db.query(`select * from horsegpt.extraction_claim_next('test')`)).rows[0];
}
async function complete(jobId, result) {
  await as("service_role", null);
  return (await db.query(`select horsegpt.extraction_complete($1, $2) n`, [jobId, result])).rows[0].n;
}
const paperResult = (extra = []) => ({
  kind: "registration_certificate", kind_confidence: 0.99, report_date: null, model: "gemini-2.5-flash-lite", ms: 1200,
  fields: [
    { field: "horse.registered_name", grp: "horse", value: "BRAZILLIONAIRE", confidence: 0.99, page: 1, region: "subject block", quote: "BRAZILLIONAIRE" },
    { field: "horse.reg_no", grp: "horse", value: "6013271", confidence: 0.98, page: 1, quote: "6013271" },
    { field: "horse.color", grp: "horse", value: "Bay", confidence: 0.97, page: 1, quote: "BAY" },
    { field: "sire.sire", grp: "pedigree", value: null, unknown: true, confidence: 0.4, page: 1, quote: "(1901)" },
    ...extra,
  ],
  tags: [{ target_kind: "date", tag_date: "2019-04-07" }],
});
// Upload, claim and complete a paper read. Returns { up, job }.
async function readPaper(uid, opts = {}, extra = []) {
  const up = await addUpload(uid, opts);
  const c = await claim();
  assert(c && c.upload_id === up, "claimed the wrong job");
  await complete(c.job_id, opts.result ?? paperResult(extra));
  return { up, job: c.job_id };
}
async function fieldId(up, field) {
  await asOwner();
  const r = await db.query(`select id from horsegpt.upload_fields where upload_id = $1 and field = $2 and decision <> 'replaced'`, [up, field]);
  return r.rows[0].id;
}
async function horse(uid, name = "Brazillionaire", visibility = "members") {
  await as("authenticated", uid);
  return (await db.query(`insert into horsegpt.animals (name, visibility) values ($1, $2) returning id`, [name, visibility])).rows[0].id;
}
// Empty the queue so each check starts clean (inside the check's transaction).
async function clearQueue() {
  await asOwner();
  await db.query(`update horsegpt.extraction_jobs set status = 'done' where status in ('queued', 'running')`);
}

// ===========================================================================
// edge function: pure parts
// ===========================================================================
await unit("edge: card numbers are blanked, other numbers kept", () => {
  assert(ex.luhnOk("4111111111111111") && !ex.luhnOk("4111111111111112"), "luhn");
  const r = ex.redactCardNumbers("Visa 4111 1111 1111 1111 paid; reg 6013271; phone 801-555-0100");
  assert(r === "Visa [number removed] paid; reg 6013271; phone 801-555-0100", r);
  const row = ex.redactRow({ field: "money.card_number", grp: "money", label: null, value: "4111111111111111", value_json: null,
    unknown: false, confidence: 1, page: 1, box: null, region: null, quote: "4111 1111 1111 1111" });
  assert(row.value === null && row.quote === null, "sensitive field kept");
  const chip = ex.redactRow({ field: "horse.microchip", grp: "horse", label: null, value: "985112003456789", value_json: null,
    unknown: false, confidence: 1, page: 1, box: null, region: null, quote: null });
  assert(chip.value === "985112003456789", "microchip removed");
  const js = ex.redactRow({ field: "money.note", grp: "money", label: null, value: null, value_json: { paid: 4111111111111111 },
    unknown: false, confidence: 1, page: 1, box: null, region: null, quote: null });
  assert(js.value_json === null || !JSON.stringify(js.value_json).includes("4111"), "card in json kept");
});

await unit("edge: model JSON is parsed, cleaned, UNKNOWN kept as unknown, never guessed", () => {
  const tpl = [{ id: "t1", record_type: "registration_certificate", name: "AQHA Certificate of Registration",
    fields: [{ field: "horse.reg_no", grp: "horse" }] }];
  const raw = ex.parseModelJson("```json\n" + JSON.stringify({
    kind: "registration_certificate", kind_confidence: 1.4, template: "AQHA Certificate of Registration",
    report_date: "2019-13-40", retake_tip: "  ",
    fields: [
      { field: "Horse.Reg No", value: "6013271", confidence: 0.98, page: 1, box: { x: 0.1, y: 0.2, w: 0.3, h: 0.05 } },
      { field: "sire.sire", group: "pedigree", value: "UNKNOWN", quote: "(1901)" },
      { field: "", value: "dropped" },
      { field: "x", group: "nonsense", value: 5, page: 0 },
    ],
    tags: [{ kind: "date", date: "2019-04-07" }, { kind: "date", date: "April" }, { kind: "place", place: "Fort Worth" }],
  }) + "\n```");
  const n = ex.normalizeResult(raw, tpl);
  assert(n.kind === "registration_certificate" && n.kind_confidence === 1 && n.template_id === "t1", JSON.stringify(n));
  assert(n.report_date === null && n.retake_tip === null, "bad date or blank tip kept");
  assert(n.fields.length === 3, `fields ${n.fields.length}`);
  assert(n.fields[0].field === "horse.reg_no" && n.fields[0].grp === "horse" && n.fields[0].box.w === 0.3, JSON.stringify(n.fields[0]));
  assert(n.fields[1].unknown === true && n.fields[1].value === null && n.fields[1].quote === "(1901)", "UNKNOWN not kept");
  assert(n.fields[2].grp === "other" && n.fields[2].value === "5" && n.fields[2].page === null, JSON.stringify(n.fields[2]));
  assert(n.tags.length === 2, JSON.stringify(n.tags));
  assert(ex.normalizeResult({ kind: "selfie" }, []).kind === "unknown", "unknown kind accepted");
  let threw = false;
  try { ex.parseModelJson("sorry, I cannot"); } catch { threw = true; }
  assert(threw, "non-JSON accepted");
});

const extractedPath = "/mnt/project-files/design-reset/uploads/extracted.json";
await unit("edge: Equi-Stat math check: the 48 HEAVENS SAKES runs add up to $77,407.40 and each year", () => {
  if (!existsSync(extractedPath)) { console.log("      (extracted.json not present; synthetic data only)"); }
  const e = existsSync(extractedPath) ? JSON.parse(readFileSync(extractedPath, "utf8")).equistat_pdf : null;
  const runs = e ? e.results.map((r) => r.value) : [{ money: 10, date: "01/02/19" }, { money: 5.5, date: "03/04/19" }];
  const life = e ? e.earnings_lifetime.value : 15.5;
  const years = e ? e.earnings_by_year : { 2019: 15.5 };
  const fields = [
    ...runs.map((v, i) => ({ field: `results[${i}]`, grp: "results", value: null, value_json: v, unknown: false })),
    { field: "earnings_lifetime", grp: "results", value: String(life), value_json: null, unknown: false },
    { field: "earnings_by_year", grp: "results", value: null, value_json: years, unknown: false },
  ];
  const c = ex.checkEarnings(fields);
  assert(c.ok === true && c.lifetime_ok === true && c.by_year_ok === true, JSON.stringify(c));
  if (e) assert(c.runs === 48 && c.runs_total === 77407.4, JSON.stringify(c));
  fields[0] = { ...fields[0], value_json: { ...fields[0].value_json, money: Number(fields[0].value_json.money) + 1 } };
  const bad = ex.checkEarnings(fields);
  assert(bad.ok === false && bad.lifetime_ok === false, "mismatch hidden");
});

await unit("edge: read modes, model request, auth and prompt", () => {
  assert(ex.readMode("image/heic", 3e6) === "inline" && ex.readMode("application/pdf", 2e7) === "file_api", "modes");
  assert(ex.readMode("video/mp4", 1e6) === "skip" && ex.readMode("text/csv", 100) === "text", "modes 2");
  assert(ex.readMode("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", 100) === "skip", "excel");
  const req = ex.modelRequest(ex.DEFAULT_API_URL, "k", "gemini-2.5-flash-lite", "p", { text: "x" });
  assert(req.url === "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent", req.url);
  assert(req.init.headers["x-goog-api-key"] === "k" && !req.url.includes("key="), "key in url");
  assert(JSON.parse(req.init.body).generationConfig.responseMimeType === "application/json", "json mode");
  let threw = false;
  try { ex.modelRequest(ex.DEFAULT_API_URL, "k", "../../evil", "p", { text: "x" }); } catch { threw = true; }
  assert(threw, "bad model name accepted");
  assert(ex.isAuthorized("Bearer a-very-long-shared-secret", "a-very-long-shared-secret", "svc"), "secret refused");
  assert(ex.isAuthorized("Bearer svc", undefined, "svc"), "service key refused");
  assert(!ex.isAuthorized("Bearer nope", "a-very-long-shared-secret", "svc") && !ex.isAuthorized(null, "x", "svc"), "bad token ok");
  assert(!ex.isAuthorized("Bearer short", "short", undefined), "short secret accepted");
  assert(ex.bytesToBase64(new TextEncoder().encode("horse")) === "aG9yc2U=", "base64");
  assert(ex.encodeStoragePath("u/a b#.pdf") === "u/a%20b%23.pdf", "path");
  const p = ex.buildPrompt([{ id: "1", record_type: "coggins", name: "Coggins", fields: [{ field: "care.expires_on" }] }], "coggins");
  assert(p.includes("care.expires_on") && p.includes("Never guess") && p.includes("card numbers"), "prompt");
  assert(ex.modelText({ candidates: [{ content: { parts: [{ text: "{}" }] } }] }) === "{}", "model text");
});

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
  assert((await db.query(`update horsegpt.uploads set title = 'Brazillionaire papers' where id = $1`, [up])).rowCount === 1, "owner edit");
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
  const open = await horse(b, "Heavens Sakes", "members");
  await as("authenticated", a);
  await mustFail(`select horsegpt.upload_field_match($1, 'animal', $2, 0.9)`, [name, hidden], /HG_NOT_FOUND/);
  await db.query(`select horsegpt.upload_field_match($1, 'animal', $2, 0.7)`, [name, open]);
  await db.query(`select horsegpt.upload_field_match($1, 'animal', null)`, [name]);
  const r = await db.query(`select target_id from horsegpt.upload_fields where id = $1`, [name]);
  assert(r.rows[0].target_id === null, "none-of-these not cleared");
  await as("authenticated", b);
  await mustFail(`select horsegpt.upload_field_match($1, 'animal', $2)`, [name, open], /HG_NOT_OWNER/);
});

await check("save: nothing becomes a fact before the tap; then facts carry file, page, words, confidence and who confirmed", async () => {
  await asOwner();
  await clearQueue();
  const a = await member();
  const b = await member();
  const { up } = await readPaper(a);
  const h = await horse(a, "BRAZILLIONAIRE", "private");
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
  const created = await horse(a, "BRAZILLIONAIRE", "private");
  const shared = await horse(a, "HEAVENS SAKES", "private");
  const second = await addUpload(a);
  await as("authenticated", a);
  await db.query(`select horsegpt.upload_field_match($1, 'animal', $2)`, [await fieldId(up, "horse.reg_no"), created]);
  await as("authenticated", a);
  await db.query(`select horsegpt.upload_link_record($1, 'animal', $2, 'created')`, [up, created]);
  await db.query(`select horsegpt.upload_link_record($1, 'animal', $2, 'created')`, [up, shared]);
  await db.query(`select horsegpt.upload_link_record($1, 'event', gen_random_uuid(), 'created', 'BFA World Champ Fut')`, [up]);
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
  const h = await horse(a, "EL SHADY ZORRERO", "members");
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

await check("cron kick: idle with an empty queue; no network extension locally means no call", async () => {
  await asOwner();
  await clearQueue();
  await as("service_role", null);
  assert((await db.query(`select horsegpt.extraction_kick() k`)).rows[0].k === "idle", "not idle");
  await asOwner();
  const a = await member();
  await addUpload(a);
  await as("service_role", null);
  assert((await db.query(`select horsegpt.extraction_kick() k`)).rows[0].k === "no_net", "kicked without pg_net");
});

// The real edge function code, with its network calls routed into this database (service_role) and a fake model.
function fakeNetwork(modelJson, calls) {
  return async (input, init = {}) => {
    calls.push(input);
    const u = new URL(input);
    if (u.pathname.startsWith("/rest/v1/rpc/")) {
      assert(init.headers.Authorization === "Bearer svc-key" && init.headers["Content-Profile"] === "horsegpt", "rpc headers");
      const name = u.pathname.split("/").pop();
      const args = JSON.parse(init.body);
      const keys = Object.keys(args);
      await as("service_role", null);
      const r = await db.query(`select * from horsegpt.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")})`,
        keys.map((k) => (typeof args[k] === "object" && args[k] !== null ? JSON.stringify(args[k]) : args[k])));
      const rows = name === "extraction_claim_next" ? r.rows : r.rows[0][name];
      return new Response(JSON.stringify(rows), { status: 200 });
    }
    if (u.pathname.startsWith("/storage/v1/object/records/")) {
      return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), { status: 200 });
    }
    if (u.hostname === "model.test") {
      assert(init.headers["x-goog-api-key"] === "model-key", "model key header");
      const body = JSON.parse(init.body);
      assert(body.contents[0].parts[1].inline_data.mime_type === "image/jpeg", "file not sent inline");
      if (modelJson === null) return new Response("overloaded", { status: 503 });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(modelJson) }] } }] }), { status: 200 });
    }
    throw new Error("unexpected call " + input);
  };
}
const fakeEnv = { supabaseUrl: "https://db.test", serviceKey: "svc-key", secret: "a-very-long-shared-secret",
  apiUrl: "https://model.test/v1beta", apiKey: "model-key", model: "gemini-2.5-flash-lite", batch: 3 };

await check("edge function end to end: reads the queued paper into fields; refuses a caller without the secret", async () => {
  await asOwner();
  await clearQueue();
  const a = await member();
  const up = await addUpload(a);
  const calls = [];
  const model = existsSync(extractedPath)
    ? (() => {
      const rp = JSON.parse(readFileSync(extractedPath, "utf8")).registration_paper;
      return { kind: "registration_certificate", kind_confidence: 0.99, template: "AQHA Certificate of Registration",
        fields: Object.entries(rp).filter(([k]) => !["unreadable", "document_type"].includes(k)).map(([k, v]) => ({
          field: k, value: typeof v.value === "object" ? null : String(v.value), confidence: v.confidence, region: v.region,
          quote: typeof v.provenance === "string" ? v.provenance.slice(0, 200) : null, page: 1 })) };
    })()
    : paperResult();
  const denied = await ex.handle(new Request("https://fn.test", { method: "POST", headers: { Authorization: "Bearer wrong" } }), fakeEnv, fakeNetwork(model, calls));
  assert(denied.status === 401 && calls.length === 0, "unauthorized call ran");
  const res = await ex.handle(new Request("https://fn.test", { method: "POST", headers: { Authorization: "Bearer a-very-long-shared-secret" } }),
    fakeEnv, fakeNetwork(model, calls));
  const out = await res.json();
  assert(res.status === 200 && out.done === 1 && out.failed === 0, JSON.stringify(out));
  await as("authenticated", a);
  const u = await db.query(`select status, kind_detected from horsegpt.uploads where id = $1`, [up]);
  assert(u.rows[0].status === "needs_review" && u.rows[0].kind_detected === "registration_certificate", JSON.stringify(u.rows[0]));
  const f = await db.query(`select field, value from horsegpt.upload_fields where upload_id = $1`, [up]);
  const name = f.rows.find((r) => r.field === "horse.registered_name");
  assert(f.rowCount >= 4 && name && name.value === "BRAZILLIONAIRE", `${f.rowCount} fields`);
  if (existsSync(extractedPath)) {
    const reg = f.rows.find((r) => r.field === "horse.reg_no");
    assert(reg.value === "6013271" && f.rowCount === 29, `${f.rowCount} fields, reg ${reg && reg.value}`);
  }
});

await check("edge function end to end: a model outage is retried later, not lost", async () => {
  await asOwner();
  await clearQueue();
  const a = await member();
  const up = await addUpload(a);
  const res = await ex.handle(new Request("https://fn.test", { method: "POST", headers: { Authorization: "Bearer svc-key" } }),
    fakeEnv, fakeNetwork(null, []));
  const out = await res.json();
  assert(out.failed === 1, JSON.stringify(out));
  await asOwner();
  const j = await db.query(`select status, attempts, error from horsegpt.extraction_jobs where upload_id = $1`, [up]);
  assert(j.rows[0].status === "queued" && j.rows[0].attempts === 1 && /503/.test(j.rows[0].error), JSON.stringify(j.rows[0]));
  assert(!/model-key|svc-key/.test(j.rows[0].error), "secret in error");
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
