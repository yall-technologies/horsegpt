// The action tables, with a reading AI and with bad ones. A pretend AI proves the code only.
import test from "node:test";
import assert from "node:assert/strict";
import { isOrder } from "../../src/features/chat-ai/domain/guided/actions/index.ts";
import { CARE_KINDS } from "../../lib/care-kinds.ts";
import { EXPENSE_KINDS } from "../../lib/expense-csv.ts";
import { LOG_KINDS, GOAL_KINDS } from "../../lib/ride-core.ts";
import { STOCK_KINDS, STOCK_USES, STOCK_SEXES } from "../../lib/stock-use.ts";
import { KINDS } from "../../lib/market/kinds.ts";
import { TEXT } from "../../src/features/my-horses/config/limits.ts";
import { ALL, BAD, run } from "./guided-act-fixtures.mjs";
import { TABLE, MUST_ASK, NOT_ORDERS } from "./guided-act-table.mjs";
import { questionWords as QUESTION_WORDS } from "../../scripts/guided-ai-test/words.mjs";

// The action files are server-only, so their input rules are written out again here.
const s = (most) => (v) => typeof v === "string" && v.trim().length >= 1 && v.length <= most;
const n = (least, most, whole = false) => (v) => typeof v === "number" && v >= least && v <= most && (!whole || Number.isInteger(v));
const e = (list) => (v) => list.includes(v);
const list = (of, most) => (v) => Array.isArray(v) && v.length <= most && v.every(of);
const keys = (pairs) => e(pairs.map((p) => p[0]));
const day = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const time = (v) => /^\d{2}:\d{2}$/.test(v);
const sex = e(["mare", "gelding", "stallion", "filly", "colt"]);
const repeat = e(["none", "weekly", "monthly", "yearly"]);
const yes = (v) => typeof v === "boolean";
const RULES = {
  log_care: [["horse", "kind"], { horse: s(120), kind: e(CARE_KINDS.map((k) => k.key)), date: day, title: s(120), product: s(120), dose: s(60), given_by: s(120), findings: s(1000), cost: n(0, 100000), next_in_weeks: n(1, 104, true) }],
  log_vitals: [["horse"], { horse: s(120), date: day, temp_f: n(90, 110), pulse: n(10, 200, true), resp: n(4, 120, true), weight_lb: n(50, 3000), bcs: n(1, 9), note: s(500) }],
  log_ride: [["kind"], { kind: keys(LOG_KINDS), horse: s(120), date: day, minutes: n(1, 1440, true), what: s(200), how_it_went: n(1, 5, true), notes: s(1000) }],
  add_expense: [["amount", "kind"], { amount: n(0.01, 1000000), kind: e(EXPENSE_KINDS), date: day, vendor: s(120), notes: s(500), horse: s(120) }],
  add_reminder: [["title", "date"], { title: s(200), date: day, time, horse: s(120), repeat }],
  mark_item_done: [["item"], { item: s(200), horse: s(120), date: day }],
  move_calendar_item: [["item", "to_date"], { item: s(200), horse: s(120), from_date: day, to_date: day }],
  add_goal: [["kind", "title"], { kind: keys(GOAL_KINDS), title: s(120), target: n(0, 100000), horse: s(120), ends_on: day }],
  mark_goal_met: [["goal"], { goal: s(200) }],
  add_horse: [["name"], { name: s(120), barn_name: s(60), breed: s(60), sex, color: s(40), foal_year: n(1950, 2100, true), sire: s(120), dam: s(120) }],
  update_horse: [["horse"], { horse: s(120), barn_name: s(60), breed: s(60), sex, color: s(40), foal_year: n(1950, 2100, true), sire: s(120), dam: s(120) }],
  add_stock: [["tag"], { tag: s(40), kind: keys(STOCK_KINDS), kind_other: s(40), use_for: keys(STOCK_USES), sex: keys(STOCK_SEXES), born_on: day, color: s(40), weight_lb: n(1, 4000, true), notes: s(500), max_runs_per_day: n(1, 50, true) }],
  log_stock_use: [["tag", "runs"], { tag: s(40), runs: n(1, 100, true), date: day, what: s(80), notes: s(500) }],
  set_ad_status: [["ad", "status"], { ad: s(200), status: e(["active", "pending", "sold", "withdrawn"]) }],
  save_market_search: [[], { kind: e(KINDS), words: s(80), breed: s(40), discipline: s(40), state: (v) => v.length === 2, min_price: n(0, 1e7), max_price: n(0, 1e7), max_age: n(0, 40, true) }],
  add_calendar_item: [["title", "date"], { title: s(200), date: day, time, horses: list(s(120), 30), area: s(40), repeat, notes: s(500) }],
  follow_horse: [["horse"], { horse: s(TEXT.name) }],
  report_horse_missing: [["horse", "last_seen_at"], { horse: s(TEXT.name), last_seen_at: s(TEXT.seenAt), date: day, stolen: yes, details: s(TEXT.alert) }],
  share_horse_card: [["horse", "for"], { horse: s(TEXT.name), for: s(TEXT.cardName), days: n(1, Number.MAX_SAFE_INTEGER, true), parts: list(e(["pedigree", "numbers", "papers", "milestones", "results"]), 5), note: s(TEXT.cardNote) }],
  add_milestone: [["horse", "title"], { horse: s(TEXT.name), title: s(TEXT.title), date: day, kind: s(TEXT.kind), note: s(TEXT.milestoneNote) }],
};
function fits({ key, args }) {
  const [need, rules] = RULES[key];
  for (const k of need) assert.ok(k in args, `${key} needs ${k}`);
  for (const [k, v] of Object.entries(args)) assert.ok(rules[k]?.(v), `${key}.${k} = ${JSON.stringify(v)}`);
}

test("a reading AI gets exactly the details the member gave", async () => {
  for (const [message, key, args] of TABLE) {
    const got = await run(message);
    assert.deepEqual(got, { propose: { key, args } }, message);
    fits(got.propose);
  }
});

test("every action in the list is covered", () => {
  const covered = new Set(TABLE.map((row) => row[1]));
  for (const key of Object.keys(RULES)) assert.ok(covered.has(key), key);
});

test("a bad AI never gets a wrong or invented detail through", async () => {
  for (const [name, say] of Object.entries(BAD)) {
    for (let round = 0; round < (name === "random" ? 20 : 1); round++) {
      for (const [message, key, args] of TABLE) {
        const got = await run(message, { say });
        if (typeof got === "object" && "propose" in got) assert.deepEqual(got.propose, { key, args }, `${name}: ${message}`);
        else assert.ok(got === "not an order" || "ask" in got, `${name}: ${message}`);
      }
      for (const [message] of [...MUST_ASK, ...NOT_ORDERS.map((m) => [m])]) {
        const got = await run(message, { say });
        assert.ok(got === "not an order" || "ask" in got, `${name}: ${message} -> ${JSON.stringify(got)}`);
      }
    }
  }
});

test("anything unproven is one plain question", async () => {
  for (const [message, piece] of MUST_ASK) {
    const got = await run(message);
    assert.ok(got !== "not an order" && "ask" in got, `${message} -> ${JSON.stringify(got)}`);
    assert.ok(got.ask.includes(piece), `${message}: ${got.ask}`);
  }
});

test("questions, take-backs and small talk are not orders", async () => {
  for (const message of NOT_ORDERS) assert.equal(await run(message), "not an order", message);
});

test("isOrder", () => {
  for (const yesPlease of ["log a ride", "Hey, can you add $40 for hay?", "please remind me to feed?", "Dusty had shots, save that"]) assert.equal(isOrder(yesPlease, QUESTION_WORDS), true, yesPlease);
  for (const no of ["Dusty got his shots today", "did you save it?", "can you tell me the date", "what should I log", "don't add it"]) assert.equal(isOrder(no, QUESTION_WORDS), false, no);
});

test("an action Admin has not switched on can't be reached", async () => {
  const without = (...off) => new Set([...ALL].filter((k) => !off.includes(k)));
  for (const [message, key] of TABLE) {
    const got = await run(message, { allowed: without(key) });
    if (got !== "not an order" && "propose" in got) assert.notEqual(got.propose.key, key, message);
  }
  for (const message of ["follow Smokin Jet Blaze", "add first barrel win to Dusty's story"]) {
    assert.equal(await run(message, { allowed: without("follow_horse", "add_milestone") }), "not an order", message);
  }
  assert.equal(await run("post an ad for my saddle", { allowed: new Set() }), "not an order");
});

test("the four longer actions are read by chat too, never answered with a link or silence", async () => {
  for (const [message, piece] of [["enter Dusty in the Saturday barrel race", "Which show"], ["post an ad for my saddle", "price"],
    ["make me a training plan", "which days"], ["write Dusty's story", "What should Dusty's About say"]]) {
    const got = await run(message);
    assert.ok(got.ask?.includes(piece), `${message} -> ${JSON.stringify(got)}`);
  }
});
