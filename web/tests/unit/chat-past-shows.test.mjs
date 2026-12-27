// Asked without a year, chat must not answer with next season's rodeos: they have no results yet.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pastShows } from "../../src/features/chat-ai/domain/past-shows.ts";

const TODAY = "2026-12-27";
const show = (ref, start_date, more = {}) => ({ src: "prca", ref, name: `Sample Rodeo ${ref}`, start_date, results: null, ...more });
const HELD = [...Array.from({ length: 70 }, (_, i) => show(`n${i}`, "2027-03-01")), show("a", "2026-11-02"), show("b", "2026-05-01"), show("c", "2025-06-01"), show("old", "2019-06-01"), show("none", "2026-07-01", { results: 0 })];
/** Answers like the live lookup: newest first, 60 rows at most, next season's among them. */
const lookup = (asks = []) => async (asked) => {
  asks.push(asked.year ?? null);
  return { ok: true, data: HELD.filter((s) => !asked.year || s.start_date.startsWith(String(asked.year))).slice(0, asked.limit) };
};
const refs = (answer) => answer.data.map((s) => s.ref);

test("shows still to come and shows without results are left out, newest first", async () => {
  assert.deepEqual(refs(await pastShows(lookup(), {}, 6, TODAY)), ["a", "b", "c"]);
  assert.deepEqual(refs(await pastShows(lookup(), {}, 2, TODAY)), ["a", "b"]);
});

test("a year the member names is the only one asked", async () => {
  const asks = [];
  assert.deepEqual(refs(await pastShows(lookup(asks), { year: 2019 }, 6, TODAY)), ["old"]);
  assert.deepEqual(asks, [2019]);
  assert.deepEqual(refs(await pastShows(lookup(), { year: 2027 }, 6, TODAY)), []);
});

test("a show asked for by name is also looked for in older years", async () => {
  const find = async (asked) => ({ ok: true, data: asked.year ? [] : [show("old", "2019-06-01")] });
  assert.deepEqual(refs(await pastShows(find, { q: "sample" }, 6, TODAY)), ["old"]);
});

test("one year that can't be read doesn't hide the others, and none at all is an error", async () => {
  const one = async (asked) => (asked.year === 2026 ? { ok: false, error: "No answer." } : { ok: true, data: [show("c", "2025-06-01")] });
  assert.deepEqual(refs(await pastShows(one, {}, 6, TODAY)), ["c"]);
  assert.deepEqual(await pastShows(async () => ({ ok: false, error: "No answer." }), {}, 6, TODAY), { ok: false, error: "No answer." });
});

test("both chat lookups for past shows go through it", () => {
  for (const file of ["shortcut-tools.ts", "tools-results.ts"]) {
    const code = readFileSync(new URL(`../../src/features/chat-ai/services/${file}`, import.meta.url), "utf8");
    assert.match(code, /pastShows\(findEvents,/);
    assert.doesNotMatch(code, /await findEvents\(/);
  }
});
