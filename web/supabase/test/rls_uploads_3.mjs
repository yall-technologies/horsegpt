// Uploads and records: row-level security, review flow and reading-queue tests, run AS the signed-in role
// ("authenticated" with a JWT subject) or as service_role where a worker is meant to run. The old extract-upload
// edge function (direct Gemini calls, no usage ledger) was retired Dec 19, 2026 on Kinnon's yes: uploads are read only
// through core/ai. The reading-queue functions stay in the database until the history cleanup decides them.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_uploads_3.mjs
// Part 3.
import { check, db, as, finish } from "./harness/rls-harness.mjs";
import { asOwner, assert, member, addUpload, clearQueue } from "./harness/uploads-helpers.mjs";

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

await finish();
