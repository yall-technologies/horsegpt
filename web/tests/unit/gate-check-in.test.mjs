import test from "node:test";
import assert from "node:assert/strict";
import { checkedIn, horsesOf } from "../../lib/producer-core.ts";

test("only a run that stands checked in counts, whatever time it still carries", () => {
  const runs = [{ status: "checked_in", checked_in_at: "x" }, { status: "entered", checked_in_at: "x" }, { status: "paid", checked_in_at: null }];
  assert.deepEqual(runs.map(checkedIn), [true, false, false]);
});

test("a horse in several classes is one horse, and two riders' horses of one name are two", () => {
  const run = (horse_name, rider_name) => ({ horse_name, rider_name });
  const got = horsesOf([run("Sample Echo", "Rider B"), run("Sample Echo", "Rider A"), run(" Sample Echo ", "Rider B"), run(null, null), run("Sample Ash", "Rider A")]);
  assert.deepEqual(got.map((h) => `${h.horse}, ${h.rider}`), ["Horse not named, Rider not named", "Sample Ash, Rider A", "Sample Echo, Rider B", "Sample Echo, Rider A"]);
  assert.equal(new Set(got.map((h) => h.key)).size, got.length);
  assert.deepEqual(horsesOf([]), []);
});
