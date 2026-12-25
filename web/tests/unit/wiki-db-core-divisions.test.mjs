// Winners the AI saves from an event: each division keeps its own places.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fromPlacings } from "../../src/features/chat-ai/domain/wiki-db-core.ts";

const row = (horse, division, extra = {}) => ({ class_name: "Open", division, go_round: null, place: "1", place_n: 1, horse, horse_ref: null, rider: null,
  rider_ref: null, time_sec: null, score: null, money: null, source_url: null, ...extra });
const save = (...rows) => Object.fromEntries(fromPlacings("Sample Futurity", "barrel", "ev1", rows).map((f) => [f.field, f.value]));

test("the 1D winner and the 2D winner are two facts, never two first places in one", () => {
  assert.deepEqual(save(row("A", "1D"), row("B", "2D")), { open_1d_place_1: "A", open_2d_place_1: "B" });
});
test("a division already in the class name isn't said twice", () => {
  assert.deepEqual(save(row("A", "1D", { class_name: "Open 1D" })), { open_1d_place_1: "A" });
});
test("no division, or a dash, saves the class alone; a real tie stays one fact", () => {
  assert.deepEqual(save(row("A", null), row("B", "-")), { open_place_1: "A; B" });
});
test("a run without a time, a scratch or a disqualification is no placing", () => {
  assert.deepEqual(save(row("A", "NT"), row("B", "SCR"), row("C", "dq")), {});
});
test("a long class name is cut before the division and the place, so places never run together", () => {
  const long = { class_name: "The Very Long Memorial Futurity Derby And Maturity Presented By A Sponsor With A Long Name" };
  const saved = save(row("A", "1D", long), row("B", "1D", { ...long, place: "2", place_n: 2 }), row("C", "1D", { ...long, go_round: "2" }));
  assert.deepEqual(Object.values(saved), ["A", "B", "C"]);
  for (const f of Object.keys(saved)) assert.match(f, /^(?=.{1,60}$)[a-z0-9_]+_1d(_2)?_place_[12]$/);
});
test("two times in one place is no tie: when the sheet doesn't say why, nobody is saved; the same time is a tie", () => {
  assert.deepEqual(save(row("A", null, { time_sec: 14.5 }), row("B", null, { time_sec: 13.9 })), {});
  assert.deepEqual(save(row("A", "1D", { time_sec: 14.5 }), row("B", "1D", { time_sec: 14.5 })), { open_1d_place_1: "A (14.5 sec); B (14.5 sec)" });
});
