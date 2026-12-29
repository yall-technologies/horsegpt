// Replies to our questions, and lists that can't be read. A pretend AI proves the code only.
import test from "node:test";
import assert from "node:assert/strict";
import { BAD, run } from "./guided-act-fixtures.mjs";

/** Sends each message in turn, keeping the talk, and returns the last answer. */
async function talk(messages, over = {}) {
  const before = [];
  let got;
  for (const message of messages) {
    got = await run(message, { ...over, before: [...before] });
    before.push({ role: "user", content: message }, { role: "assistant", content: got.ask ?? got.say ?? "Done." });
  }
  return got;
}
const done = (key, args) => ({ propose: { key, args } });

test("a reply fills the one thing asked for", async () => {
  assert.deepEqual(await talk(["log Dusty's shoes", "reset"]), done("log_care", { horse: "Dusty", kind: "reset" }));
  assert.deepEqual(await talk(["log a coggins", "Biscuit"]), done("log_care", { horse: "Biscuit", kind: "coggins" }));
  assert.deepEqual(await talk(["remind me to feed", "Friday"]), done("add_reminder", { title: "feed", date: "2027-01-01" }));
  assert.deepEqual(await talk(["add an expense for hay", "$45"]), done("add_expense", { amount: 45, kind: "feed", notes: "hay" }));
  assert.deepEqual(await talk(["add $45", "bedding"]), done("add_expense", { amount: 45, kind: "bedding" }));
  assert.deepEqual(await talk(["remind me Friday at 9 to feed", "9am"]), done("add_reminder", { title: "feed", date: "2027-01-01", time: "09:00" }));
});

test("three questions deep", async () => {
  assert.deepEqual(await talk(["log the farrier", "Maple", "trim"]), done("log_care", { horse: "Maple", kind: "trim" }));
  assert.deepEqual(await talk(["report a horse missing", "Maple", "yesterday", "the north pasture"]),
    done("report_horse_missing", { horse: "Maple", last_seen_at: "the north pasture", date: "2026-12-28" }));
});

test("yes and no to saving a plain statement", async () => {
  // Somebody else did the riding, so it may only be chat.
  const statement = "my friend rode Dusty today";
  assert.deepEqual((await talk([statement, "yes"])).propose.key, "log_ride");
  assert.deepEqual(await talk([statement, "no"]), { say: "Okay, I won't save it." });
  assert.equal(await talk([statement, "what a good boy"]), "not an order");
});

test("a reply that doesn't answer is a new message", async () => {
  assert.deepEqual(await talk(["remind me to feed", "log a trail ride"]), done("log_ride", { kind: "trail" }));
  assert.equal(await talk(["remind me to feed", "when is the farrier coming?"]), "not an order");
  assert.equal(await talk(["log a coggins", "never mind"]), "not an order");
  assert.equal(await talk(["log a coggins", "Rocket"]), "not an order");
  assert.equal(await talk(["log a coggins", "Biscuit and Dusty"]), "not an order");
});

test("a bad AI can't turn a reply into something else", async () => {
  for (const say of Object.values(BAD)) {
    const got = await talk(["log a coggins", "Biscuit"], { say });
    if (got !== "not an order" && "propose" in got) assert.deepEqual(got, done("log_care", { horse: "Biscuit", kind: "coggins" }));
  }
});

test("a list that couldn't be read is said so, never guessed", async () => {
  assert.match((await run("log a ride", { horses: null })).say, /couldn't read your horses/);
  const load = { calendar: async () => null, goals: async () => null, ads: async () => null, tags: async () => null };
  assert.match((await run("mark Dusty's farrier done", { load })).say, /couldn't read/);
});
