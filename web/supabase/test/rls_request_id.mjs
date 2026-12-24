// The site's request number lands on database rows by itself (SAAS-169).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_request_id.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, one, member } from "./harness/billing_admin-helpers.mjs";

const visit = (headers) => db.query(`select set_config('request.headers', $1, false)`, [headers]);
const log = async () => (await one(`insert into horsegpt.audit_log (action) values ('test.trace') returning request_id`)).request_id;

await check("a row saved during a visit carries that visit's number, on all four tables", async () => {
  const id = randomUUID();
  await asOwner();
  await visit(JSON.stringify({ "x-request-id": id }));
  if ((await log()) !== id) throw new Error("audit log");
  const rows = [
    await one(`insert into horsegpt.webhook_events (provider, event_id, payload_hash) values ('test', $1, 'x') returning request_id`, [randomUUID()]),
    await one(`insert into horsegpt.outbound_events (kind, dedupe_key, payload) values ('sale_paid', $1, '{}') returning request_id`, [randomUUID()]),
    await one(`insert into horsegpt_lockbox.stripe_events (event_id, type, livemode, stripe_created, payload) values ($1, 'test', false, 1, '{}') returning request_id`, [`evt_${randomUUID().replace(/-/g, "")}`]),
  ];
  if (rows.some((r) => r.request_id !== id)) throw new Error(JSON.stringify(rows));
});
await check("no number, a made-up one or broken headers never stop a save", async () => {
  await asOwner();
  for (const h of ["", "{}", "not json", JSON.stringify({ "x-request-id": "'; drop table" }), JSON.stringify({ "x-request-id": 7 })]) {
    await visit(h);
    if ((await log()) !== null) throw new Error(h);
  }
});
await check("the private question log has no request number", async () => {
  await asOwner();
  const r = await one(`select count(*)::int n from information_schema.columns where table_schema = 'horsegpt_lockbox' and table_name = 'question_log' and column_name = 'request_id'`);
  if (r.n !== 0) throw new Error("question log can be traced to a visit");
});
await check("signed-out visitors can't call it", async () => {
  await member();
  await as("anon", null);
  await mustFail(`select horsegpt.request_id()`, [], /permission denied/);
});
await finish();
