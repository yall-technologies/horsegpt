// The double dose warning names who gave what and when, and always says to check and call the vet.
import { test } from "node:test";
import assert from "node:assert/strict";
import { doubleDoseWords } from "../../lib/double-dose-words.ts";

const when = (iso) => iso.slice(11, 16);
const d = { drug: "Bute", first_by: "Ann", first_at: "2026-12-24T07:00:00Z", second_by: null, second_at: "2026-12-24T07:20:00Z" };

test("names both people in the order they gave it", () => {
  const w = doubleDoseWords(d, when);
  assert.match(w, /Bute/);
  assert.match(w, /Ann at 07:00 and someone at 07:20/);
  assert.match(w, /call your vet/);
});
