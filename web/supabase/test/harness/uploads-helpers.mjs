// Shared seeding helpers for the uploads database tests (rls_uploads_*.mjs).
import { randomUUID, createHash } from "node:crypto";
import { db, as } from "./rls-harness.mjs";

export async function asOwner() {
  await db.query("reset role");
}
export function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
export async function makeInvite(email) {
  const r = await db.query(
    `insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  return r.rows[0].code;
}
export async function signUp(code, email) {
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
export async function member() {
  const email = `${randomUUID()}@example.test`;
  return signUp(await makeInvite(email), email);
}
export async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
export const sha = (s) => createHash("sha256").update(s).digest("hex");
// As the given member: put a file in storage and register it. Returns the upload id.
export async function addUpload(uid, opts = {}) {
  await as("authenticated", uid);
  const path = `${uid}/${randomUUID()}.${opts.ext ?? "jpg"}`;
  await db.query(`insert into storage.objects (bucket_id, name, owner) values ('records', $1, $2)`, [path, uid]);
  const r = await db.query(
    `select * from horsegpt.upload_create($1, $2, $3, $4, $5, $6, $7, $8)`,
    [path, opts.mime ?? "image/jpeg", opts.size ?? 1000, opts.sha ?? sha(randomUUID()), opts.name ?? "paper.jpg",
      opts.kind ?? null, opts.animal ?? null, opts.visibility ?? "private"]);
  return r.rows[0].upload_id;
}
export async function claim() {
  await as("service_role", null);
  return (await db.query(`select * from horsegpt.extraction_claim_next('test')`)).rows[0];
}
export async function complete(jobId, result) {
  await as("service_role", null);
  return (await db.query(`select horsegpt.extraction_complete($1, $2) n`, [jobId, result])).rows[0].n;
}
export const paperResult = (extra = []) => ({
  kind: "registration_certificate", kind_confidence: 0.99, report_date: null, model: "gemini-2.5-flash-lite", ms: 1200,
  fields: [
    { field: "horse.registered_name", grp: "horse", value: "SAMPLE NOBLE GROVE", confidence: 0.99, page: 1, region: "subject block", quote: "SAMPLE NOBLE GROVE" },
    { field: "horse.reg_no", grp: "horse", value: "6013271", confidence: 0.98, page: 1, quote: "6013271" },
    { field: "horse.color", grp: "horse", value: "Bay", confidence: 0.97, page: 1, quote: "BAY" },
    { field: "sire.sire", grp: "pedigree", value: null, unknown: true, confidence: 0.4, page: 1, quote: "(1901)" },
    ...extra,
  ],
  tags: [{ target_kind: "date", tag_date: "2019-04-07" }],
});
// Upload, claim and complete a paper read. Returns { up, job }.
export async function readPaper(uid, opts = {}, extra = []) {
  const up = await addUpload(uid, opts);
  const c = await claim();
  assert(c && c.upload_id === up, "claimed the wrong job");
  await complete(c.job_id, opts.result ?? paperResult(extra));
  return { up, job: c.job_id };
}
export async function fieldId(up, field) {
  await asOwner();
  const r = await db.query(`select id from horsegpt.upload_fields where upload_id = $1 and field = $2 and decision <> 'replaced'`, [up, field]);
  return r.rows[0].id;
}
export async function horse(uid, name = "Sample Noble Grove", visibility = "members") {
  await as("authenticated", uid);
  return (await db.query(`insert into horsegpt.animals (name, visibility) values ($1, $2) returning id`, [name, visibility])).rows[0].id;
}
// Empty the queue so each check starts clean (inside the check's transaction).
export async function clearQueue() {
  await asOwner();
  await db.query(`update horsegpt.extraction_jobs set status = 'done' where status in ('queued', 'running')`);
}
