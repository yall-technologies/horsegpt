import test from "node:test";
import assert from "node:assert/strict";
import { boardFrom } from "../../src/features/producer-office/domain/board-groups.ts";

const run = (draw, time, more = {}) => ({ slot: "result", draw_position: draw, rider_name: `Sample ${draw}`, horse_name: "Sample Horse", division: null, place: null, place_label: null, time_seconds: time, time_text: null, no_time_code: null, time_to_beat: 15.1, ...more });
const cutoffs = [{ division: "1D", starts_at_seconds: 15.1 }, { division: "2D", starts_at_seconds: 15.6 }];
const places = (b) => b.divisions.map((d) => `${d.name} ${d.leaders.map((l) => `${l.place}:${l.mark}`).join(" ")}`);

test("the board: divisions from the cut-offs, ties share the better place, the next rider skips one", () => {
  const b = boardFrom([run(1, 15.1), run(2, 15.1), run(3, 15.4), run(4, 15.6), run(5, null, { no_time_code: "NT" })], { places: 5, cutoffs, scores: new Map() });
  assert.deepEqual(places(b), ["1D T-1:15.100 T-1:15.100 3:15.400", "2D 1:15.600"]);
});
test("the board: a tie past the last place shown still says it is a tie", () => {
  const b = boardFrom([run(1, 15.1), run(2, 15.2), run(3, 15.2)], { places: 2, cutoffs, scores: new Map() });
  assert.deepEqual(places(b), ["1D 1:15.100 T-2:15.200"]);
});
test("the board: judged classes rank the high score first, saved placings win once every run has one", () => {
  const judged = boardFrom([run(1, null), run(2, null)], { places: 5, cutoffs: [], scores: new Map([[1, 70], [2, 74.5]]) });
  assert.deepEqual(places(judged), [" 1:74.5 2:70"]);
  const final = boardFrom([run(1, 15.1, { division: "1D", place_label: "T-1" }), run(2, 15.1, { division: "1D", place_label: "T-1" })], { places: 5, cutoffs, scores: new Map() });
  assert.deepEqual(places(final), ["1D T-1:15.100 T-1:15.100"]);
});
