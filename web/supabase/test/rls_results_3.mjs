// StatBook (Results and standings), part 3: Results home and the live board (W19, W50). Pins are a member's own
// follows of boards and associations, in their own order, capped by an Admin setting; Live now lists events with
// placings posted inside the Admin live window, most-watched first, counting only placings the reader may see and
// never naming a follower. Usage: DATABASE_URL=postgres://... node supabase/test/rls_results_3.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { one, q, n, expect, member, producer, event } from "./harness/horses_results-helpers.mjs";

const setting = (key, v) => db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, JSON.stringify(v)]);
const flag = (key, on) => db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]);
const follow = (kind, ref, label) => db.query(`select horsegpt.follow_target($1, $2, $3, '{}', false, null)`, [kind, ref, label]);
const pin = (kind, ref, order) => db.query(`select horsegpt.pin_result_follow($1, $2, $3)`, [kind, ref, order]);
const pins = async (uid) => (await q(`select target_ref, pin_order from horsegpt.result_follows where member_id = $1 and pin_order is not null order by pin_order`, [uid])).map((r) => `${r.target_ref}:${r.pin_order}`);

await check("pins: a member pins followed boards in their own order, moves one up, unpins; the order stays 1..n", async () => {
  const A = await member();
  await as("authenticated", A);
  for (const b of ["b1", "b2", "b3"]) await follow("board", b, `SAMPLE BOARD ${b}`);
  await pin("board", "b1", 999); await pin("board", "b2", 999); await pin("board", "b3", 999);
  await asOwner();
  expect((await pins(A)).join() === "b1:1,b2:2,b3:3", `pins ${(await pins(A)).join()}`);
  await as("authenticated", A);
  await pin("board", "b3", 2);
  await pin("board", "b1", null);
  await asOwner();
  expect((await pins(A)).join() === "b3:1,b2:2", `after move ${(await pins(A)).join()}`);
});

await check("pins: only boards and associations, only a follow, capped by the Admin setting, off with the switch", async () => {
  const A = await member();
  await as("authenticated", A);
  await follow("horse", "h1", "SAMPLE HORSE");
  await mustFail(`select horsegpt.pin_result_follow('horse', 'h1', 1)`, [], /HG_BAD_VALUE/);
  await mustFail(`select horsegpt.pin_result_follow('board', 'not-followed', 1)`, [], /HG_NOT_FOUND/);
  await follow("association", "a1", "SAMPLE ASSN"); await follow("association", "a2", "SAMPLE ASSN 2");
  await asOwner(); await setting("results_pins_max", 1);
  await as("authenticated", A);
  await pin("association", "a1", 1);
  await mustFail(`select horsegpt.pin_result_follow('association', 'a2', 2)`, [], /HG_LIMIT/);
  await asOwner(); await setting("results_pins_max", 12); await flag("results_pins", false);
  await as("authenticated", A);
  await mustFail(`select horsegpt.pin_result_follow('association', 'a2', 2)`, [], /HG_OFF/);
  await asOwner(); await flag("results_pins", true);
});

await check("pins: another member can't pin or move my follows", async () => {
  const A = await member(), B = await member();
  await as("authenticated", A); await follow("board", "mine", "SAMPLE MINE");
  await as("authenticated", B);
  await mustFail(`select horsegpt.pin_result_follow('board', 'mine', 1)`, [], /HG_NOT_FOUND/);
  await asOwner();
  expect((await pins(A)).length === 0, "B pinned A's follow");
});

await check("live now: events posting inside the window, most-watched first, with watcher counts and no names", async () => {
  const P = await producer(), W1 = await member(), W2 = await member();
  const quiet = await event(P, { name: "SAMPLE QUIET SHOW" }), busy = await event(P, { name: "SAMPLE BUSY SHOW" }), old = await event(P, { name: "SAMPLE OLD SHOW" });
  await db.query(`insert into horsegpt.results (event_id, class_id, place, horse_name, time_text, status) values
    ($1, $2, 1, 'SAMPLE A', '15.1', 'official'), ($3, $4, 1, 'SAMPLE B', '15.2', 'official'), ($3, $4, null, 'SAMPLE C', null, 'unofficial'),
    ($5, $6, 1, 'SAMPLE D', '15.3', 'official')`, [quiet.event, quiet.cls, busy.event, busy.cls, old.event, old.cls]);
  // Age one event's placings past the window (the stamp trigger is skipped for this one test write).
  await db.query(`set local session_replication_role = replica`);
  await db.query(`update horsegpt.results set updated_at = now() - interval '3 days' where event_id = $1`, [old.event]);
  await db.query(`set local session_replication_role = origin`);
  for (const W of [W1, W2]) { await as("authenticated", W); await follow("event", busy.event, "SAMPLE BUSY SHOW"); }
  await as("authenticated", P);
  const rows = await q(`select * from horsegpt.results_live_now(20)`);
  const mine = rows.filter((r) => [quiet.event, busy.event, old.event].includes(r.event_id));
  expect(mine.map((r) => r.event_name).join() === "SAMPLE BUSY SHOW,SAMPLE QUIET SHOW", `order ${mine.map((r) => r.event_name).join()}`);
  expect(Number(mine[0].watchers) === 2 && Number(mine[0].lines) === 2 && Number(mine[0].unofficial) === 1, "counts wrong");
  expect(!Object.keys(mine[0]).some((k) => /member|user|follower/.test(k)), "a follower column leaked");
  await asOwner(); await flag("results_live", false);
  await as("authenticated", P);
  expect((await n(`select count(*) n from horsegpt.results_live_now(20)`)) === 0, "live row showed with the switch off");
  await asOwner(); await flag("results_live", true);
});

await check("live now: visitors can't call it; a member only counts placings they may read", async () => {
  const P = await producer(), M = await member();
  const hidden = await event(P, { name: "SAMPLE DRAFT SHOW", status: "draft" });
  await db.query(`insert into horsegpt.results (event_id, class_id, place, horse_name, status) values ($1, $2, 1, 'SAMPLE E', 'unofficial')`, [hidden.event, hidden.cls]);
  await as("anon", null);
  await mustFail(`select * from horsegpt.results_live_now(20)`, [], /permission denied/);
  await as("authenticated", M);
  expect((await n(`select count(*) n from horsegpt.results_live_now(20) where event_id = $1`, [hidden.event])) === 0, "member saw a draft event's placings");
  await asOwner();
});

await finish();
