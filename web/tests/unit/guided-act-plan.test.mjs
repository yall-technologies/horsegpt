import { test } from "node:test";
import assert from "node:assert/strict";
import { fill } from "../../src/features/chat-ai/domain/guided/actions/fill.ts";
import { addTrainingPlan as spec } from "../../src/features/chat-ai/domain/guided/actions/specs/add-training-plan.ts";

const TODAY = "2026-12-29";
const horses = [{ id: "h1", name: "Junie" }, { id: "h2", name: "Tuck" }];
const run = (message, answers = {}) => fill(spec, { message, today: TODAY, horses, records: { calendar: [], goals: [], ads: [], tags: [], shows: [] }, answers });
const args = (m, a) => { const r = run(m, a); assert.ok("args" in r, `${m} -> ${JSON.stringify(r)}`); return r.args; };
const asks = (m, field, a) => { const r = run(m, a); assert.ok("ask" in r, `${m} -> ${JSON.stringify(r)}`); assert.equal(r.ask.field, field, `${m} -> ${r.ask.text}`); return r.ask.text; };
const row = (day, exercise, minutes) => ({ day, exercise, minutes });

test("full plans", () => {
  assert.deepEqual(args("make Junie a 4 week plan: monday barrels 30 min, wed long trot 45, sat trail an hour"),
    { title: "Junie training plan", horse: "Junie", starts_on: TODAY, weeks: 4, items: [row(1, "barrels", 30), row(3, "long trot", 45), row(6, "trail", 60)] });
  assert.deepEqual(args("training plan: mon wed fri long trot 20 min").items, [row(1, "long trot", 20), row(3, "long trot", 20), row(5, "long trot", 20)]);
  assert.equal(args("training plan for tuck, mon barrels 30").weeks, 4);
  assert.equal(args("workout schedule for Tuck for 6 weeks. Tuesday poles 25 minutes and Thursday hill work 40").weeks, 6);
  assert.equal(args("build a training plan starting tomorrow: sun trail 1 hour").starts_on, "2026-12-30");
  assert.equal(args("make tuck a training plan starting monday: tue barrels 30").starts_on, "2027-01-04");
  assert.equal(args("new training plan called Spring tune-up: fri lope circles 15 min").title, "Spring tune-up");
  assert.equal(args("training plan for Junie, goal is to build her topline: mon backing 10 min").goal, "build her topline");
  assert.equal(args("training plan: sunday off, monday round pen half an hour").items.length, 1);
  assert.equal(args("training plan:\nmon - walk trot 20\nthurs - barrels 35").items.length, 2);
});

test("messy but clear", () => {
  assert.equal(args("pls make junie a 4 wk plan mon barrels 30min wed long trot 45 sat trail an hr").items[2].minutes, 60);
  assert.deepEqual(args("training plan for junie for the next 6 weeks - tues: pole bending 25, fri: lunge 15 starting jan 4"),
    { title: "Junie training plan", horse: "Junie", starts_on: "2027-01-04", weeks: 6, items: [row(2, "pole bending", 25), row(5, "lunge", 15)] });
  assert.deepEqual(args("training plan: mon barrels 30 min for junie").items, [row(1, "barrels", 30)]);
  assert.deepEqual(args("training plan: mon barrels 30, wed rest").items, [row(1, "barrels", 30)]);
  assert.equal(args("training plan: monday and thursday: lope 15 min").items.length, 2);
});

test("questions and their replies", () => {
  asks("make junie a 4 week plan", "items");
  assert.equal(args("make junie a 4 week plan", { items: "monday barrels 30 min" }).items[0].minutes, 30);
  asks("make junie a 4 week plan", "items", { items: "whatever you think" });
  const m = "training plan: monday barrels, wed trot 45";
  assert.match(asks(m, "minutes_monday_0"), /barrels/);
  assert.equal(args(m, { minutes_monday_0: "30" }).items[0].minutes, 30);
  assert.equal(args(m, { minutes_monday_0: "an hour" }).items[0].minutes, 60);
  asks("training plan for a few weeks: mon trot 20", "weeks");
  assert.equal(args("training plan for a few weeks: mon trot 20", { weeks: "3" }).weeks, 3);
  asks("2 month training plan: mon trot 20", "weeks");
  asks("40 week training plan: mon trot 20", "weeks");
  asks("training plan for him: mon trot 20", "horse");
  assert.equal(args("training plan for him: mon trot 20", { horse: "Tuck" }).horse, "Tuck");
  asks("training plan for Junie and Tuck: mon trot 20", "horse");
  asks("training plan starting next week: mon trot 20", "starts_on");
  assert.equal(args("training plan starting next week: mon trot 20", { starts_on: "Jan 4" }).starts_on, "2027-01-04");
});

test("doubtful or left over details are never saved", () => {
  for (const m of [
    "training plan: mon-fri trot 20", "training plan: every day trot 20", "training plan: mon trot 3 miles",
    "training plan: mon 3 sets of poles 20", "training plan: mon trot or lope 20", "training plan: mon trot about 20",
    "training plan: mon trot 20 45", "training plan: mon trot 20. she hates the trailer", "training plan for Rocket: mon trot 20",
    "training plan: mon 30", "training plan: monday trot 20 min then walk her out",
  ]) assert.ok("ask" in run(m), `${m} -> ${JSON.stringify(run(m))}`);
});

test("gate", () => {
  for (const m of ["make junie a 4 week plan", "training plan: mon trot 20", "workout schedule for tuck", "can you build a training plan"]) assert.ok(spec.gate(m), m);
  for (const m of ["how do i make a training plan?", "what is on junie's training plan", "write down that we started the training plan", "delete my training plan", "remind me to make a training plan", "i love this training plan", "where are my training plans"]) assert.ok(!spec.gate(m), m);
});
