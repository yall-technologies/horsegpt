// The AI as a safety net: what it may add, and what a bad one can never do. The test AI answers from a small key.
import test from "node:test";
import assert from "node:assert/strict";
import { BAD, TODAY, run } from "./guided-act-fixtures.mjs";

const PAST = "Write down something", PLAN = "Plan or change", HORSES = "Add a horse", LISTS = "Change my goals";
/** Picks the line that starts with one of the key's texts, else "Something else". */
export const keyed = (...picks) => {
  const say = async ({ prompt }) => {
    say.asks += 1;
    const lines = [...prompt.matchAll(/^(\d+)\. (.*)$/gm)];
    return (lines.find((l) => picks.some((p) => l[2].startsWith(p))) ?? lines.find((l) => l[2].startsWith("Something else")))[1];
  };
  say.asks = 0;
  return say;
};
const card = (key, args) => ({ propose: { key, args } });
/** Every word of a value stands in the message. */
const made = (value, message) => String(value).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).every((w) => ` ${message.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `.includes(` ${w} `));

test("a message the gates miss is read once the AI names the action", async () => {
  const ridden = "Dusty has gone 40 minutes under saddle and was a peach", holler = "holler at me on friday to pull the round bales";
  assert.equal(await run(ridden, { say: BAD.none }), "not an order");
  assert.match((await run(ridden, { say: keyed(PAST, "Save a ride") })).ask, /What kind of ride/);
  const got = await run(holler, { say: keyed(PLAN, "Set a reminder") });
  assert.equal(got.propose?.args.date, "2027-01-01", JSON.stringify(got));
  assert.ok(got.propose.key === "add_reminder" && made(got.propose.args.title, holler), got.propose.args.title);
});

test("a pick the words don't back up is put to the member, and a yes lands", async () => {
  const message = "Maple is buckskin", say = keyed(HORSES, "Change a horse");
  const asked = await run(message, { say });
  assert.match(asked.ask, /^Do you want me to do this: change a horse's details\?$/);
  const before = [{ role: "user", content: message }, { role: "assistant", content: asked.ask }];
  assert.deepEqual(await run("yes", { say, before }), card("update_horse", { horse: "Maple", color: "Buckskin" }));
  assert.deepEqual(await run("no", { say, before }), { say: "Okay, I won't save it." });
});

test("a reply to a question asked through the net lands, two deep", async () => {
  const message = "somebody holler at me about the round bales", say = keyed(PLAN, "Set a reminder");
  const one = await run(message, { say });
  assert.equal(one.ask, "What day should I remind you?");
  const before = [{ role: "user", content: message }, { role: "assistant", content: one.ask }];
  const done = await run("friday", { say, before });
  assert.equal(done.propose?.key, "add_reminder", JSON.stringify(done));
  assert.equal(done.propose.args.date, "2027-01-01");
  const poor = "my trailer has got to go to a new home", sell = keyed(LISTS, "Post a new");
  const price = await run(poor, { say: sell });
  assert.ok(price.ask, JSON.stringify(price));
  const state = await run("$4,000", { say: sell, before: [{ role: "user", content: poor }, { role: "assistant", content: price.ask }] });
  assert.ok(state.ask && state.ask !== price.ask, JSON.stringify(state));
});

// Whatever the AI says, these never reach it, or never become anything.
const NEVER = ["thanks so much for that", "howdy how are things", "is Dusty due for shots", "don't log anything for Dusty", "my neighbor's mare got wormed",
  "Dusty is colicking and I am scared", "Dusty won't eat and is pawing", "we had to put Dusty down today", "Maple passed away last night", "Dusty might get shots friday",
  "whats dusty on for meds", "whosdue for teeth", "vinegar on a cut is that any good", "our friend rosas mare had her colt early"];

test("hellos, questions, don'ts, other people's horses, worry and loss are never asked about", async () => {
  for (const message of NEVER) for (const pair of [[PAST, "Save shots"], [PLAN, "Set a reminder"], [HORSES, "Change a horse"]]) {
    const say = keyed(...pair), got = await run(message, { say });
    assert.ok(got === "not an order" || got.say, `${message} -> ${JSON.stringify(got)}`);
    assert.equal(say.asks, 0, `${message} was shown to the AI`);
  }
});

const CHAT = ["Dusty is such a good boy", "the barn sure is quiet this evening", "Maple has the prettiest head on her", "we hauled 3 horses 200 miles and it rained",
  "Biscuit ran his heart out on Saturday", "log that Dusty won $500", "my truck needs tires before the 5th", "Dusty and Maple stood 40 minutes tied"];
const KEYS = { [PAST]: ["Save shots", "Save a temp", "Save a ride", "Record money", "Save how", "Mark something", "Mark one"], [PLAN]: ["Set a reminder", "Put a visit", "Move something", "Build a", "Enter one"],
  [HORSES]: ["Add a new horse", "Change a horse", "Report one", "Make a horse", "Follow", "Write a", "Add something"], [LISTS]: ["Set a new goal", "Mark one", "Change one", "Post a new", "Save a market", "Add a head"] };

test("every action survives a message its gate would refuse, and no detail is made up", async () => {
  for (const message of CHAT) for (const [group, actions] of Object.entries(KEYS)) for (const action of actions) {
    const got = await run(message, { say: keyed(group, action) });
    if (typeof got !== "object" || !("propose" in got)) continue;
    assert.ok(!Array.isArray(got.propose), `${message}: two cards`);
    // "date" may be worked out from the day words, and "kind" is one of the app's own.
    for (const [field, value] of Object.entries(got.propose.args)) {
      if (["date", "kind", "horse", "horses"].includes(field)) continue;
      assert.ok(made(value, message), `${message} [${action}] made up ${field}: ${value}`);
    }
  }
});

test("a bad AI makes at most one card, and never from thin air", async () => {
  const chatty = async () => "Sure! I think it could be 1 or 2, happy to help.", empty = async () => "", last = async ({ prompt }) => [...prompt.matchAll(/^(\d+)\. /gm)].pop()[1];
  const top = async ({ prompt }) => /^(\d+)\. /m.exec(prompt)[1];
  for (const [name, say] of Object.entries({ ...BAD, chatty, empty, last, top })) for (let round = 0; round < (name === "random" ? 60 : 1); round++) for (const message of CHAT) {
    const got = await run(message, { say });
    if (name !== "random") assert.equal(got, "not an order", `${name}: ${message}`);
    else assert.ok(got === "not an order" || "ask" in got || !Array.isArray(got.propose), `${name}: ${message}`);
  }
  assert.equal(TODAY, "2026-12-29");
});
