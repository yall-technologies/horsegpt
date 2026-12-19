// Row-level security tests for wave 5 content: news, sponsors, directory, jobs, coaching, services
// (migration 20261217040000_horsegpt_wave5_content.sql). Run AS the signed-in role, never as the service key.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_wave5_content_2.mjs
// Part 2 of 2.
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, count, member, admin } from "./harness/wave5_content-helpers.mjs";

// ---------------------------------------------------------------------------
// services
// ---------------------------------------------------------------------------
await check("services: a request becomes my support ticket; others can't see it; admins can", async () => {
  const m = await member();
  const other = await member();
  const ad = await admin();
  await as("authenticated", m);
  await mustFail(`select * from horsegpt.service_request_create('payment', 'x', 'Please enter me in the show.')`, [], /HG_BAD_KIND/);
  await mustFail(`select * from horsegpt.service_request_create('entry_service', 'x', 'short')`, [], /HG_EMPTY/);
  const r = await one(`select * from horsegpt.service_request_create('entry_service', 'Fall Classic Sample', 'Enter Dash Sample in the 3D barrel race.', '{"event": "Fall Classic Sample"}')`);
  assert(r.ticket_no > 0 && r.due_at, "no ticket");
  const t = await one(`select subject, topic, status from horsegpt.support_tickets where id = $1`, [r.ticket_id]);
  assert(t.subject === "Entry service: Fall Classic Sample" && t.status === "open", JSON.stringify(t));
  assert((await db.query(`select * from horsegpt.my_service_requests()`)).rows.length === 1, "my list");
  await mustFail(`insert into horsegpt.service_requests (kind, ticket_id) values ('entry_service', $1)`, [r.ticket_id], /permission denied/);
  await as("authenticated", other);
  assert((await count(`select count(*) n from horsegpt.service_requests`)) === 0, "other sees request");
  assert((await db.query(`select * from horsegpt.my_service_requests()`)).rows.length === 0, "other list");
  await as("authenticated", ad);
  assert((await count(`select count(*) n from horsegpt.service_requests where id = $1`, [r.request_id])) === 1, "admin can't see");
});

await finish();
