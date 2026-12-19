// Messages M12 / W24-W25 (20261219124000_horsegpt_messages_calls.sql): 1:1 calls follow the private-message rule
// (adult-minor refused, also at join), ring, answer, missed and declined lines in the chat, group calls and audio rooms
// by chat membership, Admin switches, and the private call channel for members only while the call is live.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_calls.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember, birthDate } from "./harness/profiles_social-helpers.mjs";
import { makeGroup, joinActive } from "./harness/wave5_groups-helpers.mjs";

const TEEN_AGE = 16;
const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const member = async (extra) => { await asOwner(); return newMember(extra); };
async function pair() {
  const [a, b] = [await member(), await member()];
  await as("authenticated", a);
  const t = (await one(`select horsegpt.dm_open($1) t`, [b])).t;
  return { a, b, t };
}
// A 1:1 thread made by hand (the app refuses to open one between an adult and a minor).
async function rawThread(x, y) {
  await asOwner();
  const t = (await one(`insert into horsegpt_lockbox.dm_threads (kind) values ('direct') returning id`)).id;
  await db.query(`insert into horsegpt_lockbox.dm_members (thread_id, link_id) select $1, l.link_id from horsegpt_lockbox.links l where l.user_id = any($2)`, [t, [x, y]]);
  return t;
}
const callLine = async (c) => { await asOwner(); return (await one(`select card from horsegpt_lockbox.dm_messages where card ->> 'call' = $1::text`, [c])).card; };
const setSwitch = async (key, on) => { await asOwner(); await db.query(`update horsegpt.feature_switches set enabled = $2 where key = $1`, [key, on]); };

await check("1:1 call: rings the other member, answer, both hang up, one 'call' line with its length (no words kept)", async () => {
  const { a, b, t } = await pair();
  await as("authenticated", a);
  const c = (await one(`select horsegpt.call_start($1, 'video') id`, [t])).id;
  await asOwner();
  assert((await one(`select count(*)::int n from horsegpt.notifications where user_id = $1 and kind = 'incoming_call'`, [b])).n === 1, "no ring");
  await as("authenticated", b);
  assert((await rows(`select * from horsegpt.call_active($1)`, [t]))[0]?.id === c, "join bar missing");
  await db.query(`select horsegpt.call_join($1)`, [c]);
  const s = await one(`select * from horsegpt.call_state($1)`, [c]);
  assert(s.answered_at && s.people.length === 2 && !s.started_by_me, `state wrong ${JSON.stringify(s)}`);
  await db.query(`select horsegpt.call_leave($1)`, [c]);
  await as("authenticated", a);
  await db.query(`select horsegpt.call_leave($1)`, [c]);
  const card = await callLine(c);
  assert(card.kind === "call" && card.call_kind === "video" && card.missed === false && card.reason === "ended", `line wrong ${JSON.stringify(card)}`);
  await as("authenticated", b);
  await mustFail(`select horsegpt.call_join($1)`, [c], /HG_CALL_ENDED/);
});

await check("unanswered calls end as missed after Admin's ring time; a declined 1:1 call ends for both", async () => {
  const { a, b, t } = await pair();
  await as("authenticated", a);
  const c = (await one(`select horsegpt.call_start($1, 'voice') id`, [t])).id;
  await asOwner();
  await db.query(`update horsegpt_lockbox.call_sessions set started_at = now() - interval '10 minutes' where id = $1`, [c]);
  await as("service_role", null);
  assert((await one(`select horsegpt.calls_ring_run() n`)).n >= 1, "ring job did nothing");
  const card = await callLine(c);
  assert(card.missed === true && card.reason === "missed" && card.seconds === 0, `missed line wrong ${JSON.stringify(card)}`);
  await as("authenticated", a);
  const c2 = (await one(`select horsegpt.call_start($1, 'voice') id`, [t])).id;
  assert(c2 !== c, "ended call reused");
  await as("authenticated", b);
  await db.query(`select horsegpt.call_decline($1)`, [c2]);
  assert((await callLine(c2)).reason === "declined", "decline didn't end the call");
  await as("authenticated", a);
  await mustFail(`select horsegpt.calls_ring_run()`, [], /permission denied/);
});

await check("adult-minor 1:1 calls refused both ways (same rule as private messages), also at join", async () => {
  const adult = await member();
  const kid = await member({ is_18_plus: false, birth_date: birthDate(TEEN_AGE) });
  const t = await rawThread(adult, kid);
  await as("authenticated", adult);
  await mustFail(`select horsegpt.call_start($1, 'voice')`, [t], /youth_rule/);
  await as("authenticated", kid);
  await mustFail(`select horsegpt.call_start($1, 'voice')`, [t], /youth_rule/);
  await asOwner();
  const c = (await one(`insert into horsegpt_lockbox.call_sessions (thread_id, kind) values ($1, 'voice') returning id`, [t])).id;
  await as("authenticated", kid);
  await mustFail(`select horsegpt.call_join($1)`, [c], /youth_rule/);
  assert(!(await one(`select horsegpt.dm_realtime_ok($1) ok`, [`call:${c}`])).ok, "minor joins the call channel");
});

await check("group calls and audio rooms follow chat membership; outsiders get nothing; Admin switches stop them", async () => {
  const [owner, a, out] = [await member(), await member(), await member()];
  const g = await makeGroup(owner, "Call Club", "open");
  await joinActive(g.id, a);
  await as("authenticated", owner);
  const t = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t;
  const room = (await one(`select horsegpt.call_start($1, 'room') id`, [t])).id;
  await as("authenticated", a);
  assert((await one(`select horsegpt.call_start($1, 'voice') id`, [t])).id === room, "second start didn't join the live call");
  await db.query(`select horsegpt.call_hand($1, true)`, [room]);
  assert((await one(`select * from horsegpt.call_state($1)`, [room])).people.some((p) => p.me && p.hand), "hand not raised");
  assert((await one(`select horsegpt.dm_realtime_ok($1) ok`, [`call:${room}`])).ok, "member can't use the call channel");
  await as("authenticated", out);
  await mustFail(`select horsegpt.call_join($1)`, [room], /Call not found/);
  await mustFail(`select * from horsegpt.call_state($1)`, [room], /Call not found/);
  assert(!(await one(`select horsegpt.dm_realtime_ok($1) ok`, [`call:${room}`])).ok, "outsider on the call channel");
  await as("authenticated", a);
  await db.query(`select horsegpt.call_leave($1)`, [room]);
  await as("authenticated", owner);
  await db.query(`select horsegpt.call_leave($1)`, [room]);
  assert(!(await one(`select horsegpt.dm_realtime_ok($1) ok`, [`call:${room}`])).ok, "channel open after the call ended");
  await setSwitch("messages_group_calls_on", false);
  await as("authenticated", owner);
  await mustFail(`select horsegpt.call_start($1, 'voice')`, [t], /HG_CALLS_OFF/);
  const p = await pair();
  await setSwitch("messages_video_calls_on", false);
  await as("authenticated", p.a);
  await mustFail(`select horsegpt.call_start($1, 'video')`, [p.t], /HG_CALLS_OFF/);
  await mustFail(`select horsegpt.call_start($1, 'room')`, [p.t], /HG_CALLS_OFF/);
});

await finish();
