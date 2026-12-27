// A commission message the receiver keeps failing on is tried a set number of times, parked where staff see it, and never lost.
// The real sender runs against made-up messages. Usage: DATABASE_URL=postgres://... node supabase/test/rls_commission_tries.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, asOwner, member, one } from "./harness/billing_admin-helpers.mjs";
import { sendCommissions, waitOver } from "./harness/stripe-doors.mjs";

const TRIES = 3;
/** Clears what the set-up lined up, and sets a short limit the way Admin does. */
async function start(tries = TRIES) {
  const staff = await admin("owner");
  await sendCommissions();
  await asOwner();
  await limit(tries);
  return staff;
}
const limit = (n) => db.query("update horsegpt.system_settings set value = to_jsonb($1::int) where key = 'commission_send_tries'", [n]);
const LINES = {
  second: { add: "insert into horsegpt.lane4_outbox (dedupe_key, kind, payload) values ($1, 'sale_paid', jsonb_build_object('stripe_id', $1::text)) returning id",
    parked: "select status = 'dead' p from horsegpt.lane4_outbox where id = $1", job: "lane4-outbox-" },
  first: { add: "insert into horsegpt.outbound_events (dedupe_key, kind, payload) values ($1, 'sale_paid', jsonb_build_object('stripe_id', $1::text)) returning id",
    parked: "select dead_lettered_at is not null p from horsegpt.outbound_events where id = $1", job: "commission-event-" },
};
const add = async (line) => { await asOwner(); return (await one(LINES[line].add, [`in_${randomUUID()}`])).id; };
const parked = async (line, id) => { await asOwner(); return (await one(LINES[line].parked, [id])).p; };
const job = async (line, id) => { await asOwner(); return one("select dlq_uuid, status, error from core.event_dlq where dedupe_key = $1", [LINES[line].job + id]); };
const told = async (uid) => { await asOwner(); return (await one("select count(*)::int n from horsegpt.notifications where user_id = $1 and kind = 'staff_alert' and link = '/admin/dlq'", [uid])).n; };
const ids = async (reply) => (await sendCommissions(reply)).map((m) => m.id);
async function fail(times, reply = 500) {
  const got = [];
  for (let i = 0; i < times; i++) { await waitOver(); got.push(...await ids(reply)); }
  return got;
}
async function runAgain(staff, id) {
  await as("authenticated", staff);
  await db.query("select horsegpt.graph_replay_dlq($1, 'the receiver is fixed')", [id]);
}

for (const line of Object.keys(LINES)) {
  await check(`${line} line: a message that always fails is tried ${TRIES} times, parked, told to staff, and sent once staff run it again`, async () => {
    const staff = await start(), id = await add(line);
    assert.deepEqual(await fail(TRIES - 1), [id, id]);
    assert.deepEqual([await parked(line, id), await job(line, id), await told(staff)], [false, undefined, 0]);
    assert.deepEqual(await fail(5), [id], "the last try, and none after it");
    const parkedJob = await job(line, id);
    assert.deepEqual([await parked(line, id), parkedJob.status, parkedJob.error, await told(staff)], [true, "open", "Not sent. Tries: 3. Last answer: HTTP 500", 1]);

    await runAgain(staff, parkedJob.dlq_uuid);
    assert.deepEqual(await fail(5), [id, id, id], "all its tries again");
    assert.equal((await job(line, id)).status, "open", "it shows in Failed jobs a second time");
    await runAgain(staff, parkedJob.dlq_uuid);
    assert.deepEqual(await ids(), [id]);
    await waitOver();
    assert.deepEqual(await ids(), [], "sent once");
    await runAgain(staff, parkedJob.dlq_uuid);
    await waitOver();
    assert.deepEqual(await ids(), [], "running a sent message again sends nothing");
  });

  await check(`${line} line: 100 messages that always fail don't hold up the ones behind them`, async () => {
    await start();
    for (let i = 0; i < 100; i++) await add(line);
    const behind = await add(line);
    assert.equal((await ids(500)).includes(behind), false);
    assert.deepEqual(await ids(), [behind]);
  });
}

await check("many parked messages make one alert a day, and each one shows in Failed jobs", async () => {
  const staff = await start(1), some = [await add("first"), await add("second"), await add("second")];
  await fail(1);
  assert.equal(await told(staff), 1);
  assert.deepEqual([(await job("first", some[0])).status, (await job("second", some[1])).status, (await job("second", some[2])).status], ["open", "open", "open"]);
});

await check("a refused message is parked at once and staff are told", async () => {
  const staff = await start(), id = await add("second");
  assert.deepEqual(await fail(3, 400), [id]);
  assert.deepEqual([await parked("second", id), (await job("second", id)).error, await told(staff)], [true, "Not sent. Tries: 1. Last answer: HTTP 400", 1]);
});

await check("a run that dies doesn't use up a try, and two runs can't take the same message", async () => {
  await start(1);
  const id = await add("second");
  const take = async () => (await db.query("select id, tries from horsegpt.lane4_outbox_batch(100)")).rows;
  assert.deepEqual(await take(), [{ id, tries: 0 }]);
  assert.deepEqual(await take(), []);
  await waitOver();
  assert.deepEqual(await ids(), [id]);
});

await check("the wait doubles after each try, up to a day", async () => {
  const { rows } = await db.query("select extract(epoch from horsegpt.commission_wait(n))::int / 60 m from unnest(array[1, 2, 3, 11, 12, 50]) n");
  assert.deepEqual(rows.map((r) => r.m), [1, 2, 4, 1024, 1440, 1440]);
});

await check("staff change the limit in Admin; a lower one parks what is past it, and 0 is refused", async () => {
  const staff = await start(5), id = await add("second");
  await fail(2);
  await as("authenticated", staff);
  await db.query("select horsegpt.admin_set_setting('commission_send_tries', '2'::jsonb, 'fewer tries')");
  await mustFail("select horsegpt.admin_set_setting('commission_send_tries', '0'::jsonb, 'no tries')", [], /HG_/);
  assert.deepEqual(await ids(), []);
  assert.equal(await parked("second", id), true);
});

await check("members can't take, park or send these messages", async () => {
  const uid = await member();
  await as("authenticated", uid);
  for (const call of ["lane4_outbox_batch(1)", "lane4_outbox_wait(gen_random_uuid(), 'x')", "lane4_outbox_result(gen_random_uuid(), true, null)", "service_outbound_batch(1)",
    "service_outbound_result(gen_random_uuid(), true, null)", "commission_park_spent()", "commission_park('x', '{}', 1, null)", "tell_staff('other', 'x', 'x', 'x', '/')"])
    await mustFail(`select horsegpt.${call}`, [], /permission denied/);
});
await finish();
