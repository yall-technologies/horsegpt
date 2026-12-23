// The reading queue and the app's own reads: what the reader files, and that it never undoes a member's choice.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_upload_reader.mjs
import { as, asOwner, check, db, finish } from "./harness/rls-harness.mjs";
import { addUpload, assert, claim, clearQueue, complete, member } from "./harness/uploads-helpers.mjs";
import { readResult } from "../../src/features/uploads-documents/domain/fields-from-read.ts";

const none = { value: null, confidence: null, region: "", quote: "" };
const read = {
  document_kind: "registration_paper", document_title: "Certificate of Registration", report_date: "2019-04-07", readable: true, retake_tip: null,
  horse: { name: { value: "SAMPLE NOBLE GROVE", confidence: 0.99, region: "top", quote: "SAMPLE NOBLE GROVE" }, reg_no: none, breed: none, color: none, sex: none, foal_date: none, foaled_in: none, conception: none },
  ancestors: [{ path: "SD", name: "SAMPLE DAM", reg_no: null, year: null, confidence: 0.8, region: "chart" }],
  people: [], earnings_by_year: [{ year: "2015", amount: 120 }], earnings_total: null,
  placings: [{ date: "12/07/15", show: "Sample Futurity", round: null, place: 2, tie: false, money: 120, code: null, restricts: null, owner: null, rider: null, time: null }],
};
const setStatus = async (up, status) => { await asOwner(); await db.query(`update horsegpt.uploads set status = $2 where id = $1`, [up, status]); };
const statusOf = async (up) => { await asOwner(); return (await db.query(`select status from horsegpt.uploads where id = $1`, [up])).rows[0].status; };
const start = async () => { await clearQueue(); return addUpload(await member()); };

await check("a read file's lines are all kept, with the record type and date", async () => {
  const up = await start();
  const n = await complete((await claim()).job_id, readResult(read, "m", 5));
  assert(n === 5, `kept ${n}`);
  await asOwner();
  const u = (await db.query(`select status, kind_detected, report_date::text d from horsegpt.uploads where id = $1`, [up])).rows[0];
  assert(u.status === "needs_review" && u.kind_detected === "registration_certificate" && u.d === "2019-04-07", JSON.stringify(u));
  const f = await db.query(`select field, is_unknown from horsegpt.upload_fields where upload_id = $1 order by seq`, [up]);
  assert(f.rows.every((r) => !r.is_unknown), JSON.stringify(f.rows));
});
await check("an unreadable page asks for a retake", async () => {
  const up = await start();
  await complete((await claim()).job_id, readResult({ ...read, readable: false }, null, 0));
  assert((await statusOf(up)) === "needs_retake", "no retake");
});
await check("a file its owner took back is never read, and never comes back", async () => {
  const waiting = await start();
  await setStatus(waiting, "undone");
  assert((await claim()) === undefined, "claimed a file that was taken back");
  const reading = await start();
  const job = await claim();
  await setStatus(reading, "undone");
  await complete(job.job_id, readResult(read, "m", 5));
  assert((await statusOf(reading)) === "undone" && (await statusOf(waiting)) === "undone", "came back");
});
await check("a saved file stays saved when its read finishes or fails", async () => {
  const up = await start();
  await setStatus(up, "saved");
  await complete((await claim()).job_id, readResult(read, "m", 5));
  assert((await statusOf(up)) === "saved", "read changed it");
  const other = await start();
  await setStatus(other, "saved");
  const job = await claim();
  await as("service_role", null);
  await db.query(`select horsegpt.extraction_fail($1, 'model busy')`, [job.job_id]);
  assert((await statusOf(other)) === "saved", "failure changed it");
});
await finish();
