// Ticking, crossing, striking or scratching something off can only finish a calendar item or a goal, never write a record.
import test from "node:test";
import assert from "node:assert/strict";
import { BAD, run } from "./guided-act-fixtures.mjs";
import { crossing } from "../../src/features/chat-ai/domain/guided/actions/gates.ts";

const FINISHES = new Set(["mark_item_done", "mark_goal_met"]);
const keyOf = (got) => got.propose?.key;

test("the words mean finished only when something goes off a list", () => {
  for (const said of ["tick off the farrier", "cross dusty's trim off", "scratch that off my list", "strike the roping off the calendar", "checked it off", "take the vet visit off my to do list"]) assert.equal(crossing(said), true, said);
  for (const said of ["scratch dusty from the show", "check if he took the shoes off", "maple scratched her mane off", "take his blanket off", "cross ties are broken"]) assert.equal(crossing(said), false, said);
});
test("a calendar item is marked done, not written down as care or a ride", async () => {
  for (const said of ["tick off dusty's farrier", "cross dusty's farrier off my list", "scratch dusty's farrier off", "please strike dusty's farrier off the calendar"]) {
    const got = await run(said);
    assert.equal(keyOf(got), "mark_item_done", `${said}: ${JSON.stringify(got)}`);
    assert.match(got.propose.args.item, /farrier/);
  }
  assert.equal(keyOf(await run("tick off the team roping practice")), "mark_item_done", "a practice is not a ride log");
});
test("a goal is marked met", async () => {
  const got = await run("cross the run a 1D goal off");
  assert.equal(keyOf(got), "mark_goal_met", JSON.stringify(got));
});
test("whatever the AI picks, nothing else can come of it", async () => {
  for (const said of ["tick off dusty's trim and shots", "scratch the 40 dollars for hay off my list", "cross off dusty's 30 minute ride", "check the new horse off the list"])
    for (const [name, say] of Object.entries(BAD)) {
      const { propose } = await run(said, { say });
      for (const p of [propose ?? []].flat()) assert.ok(FINISHES.has(p.key), `${name}: ${said} gave ${p.key}`);
    }
});
