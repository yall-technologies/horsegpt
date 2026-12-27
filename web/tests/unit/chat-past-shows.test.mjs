// Asked without a year, chat must not answer with next season's rodeos: they have no results yet.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pastShows } from "../../src/features/chat-ai/domain/past-shows.ts";

const TODAY = "2026-12-27";
const show = (ref, start_date, more = {}) => ({ src: "prca", ref, name: `Sample Rodeo ${ref}`, start_date, results: null, ...more });
const HELD = [show("e", "2026-12-20", { src: "equine" }), ...Array.from({ length: 70 }, (_, i) => show(`n${i}`, "2027-03-01")), show("a", "2026-11-02"), show("b", "2026-05-01"), show("c", "2025-06-01"), show("old", "2019-06-01"), show("none", "2026-07-01", { results: 0 })];
/** A pro rodeo from October 1 on is filed under the next year, as in the live lookup. */
const seasonOf = (s) => Number(s.start_date.slice(0, 4)) + (s.src === "prca" && s.start_date.slice(5) >= "10-01" ? 1 : 0);
/** Answers like the live lookup: newest first, 60 rows at most, next season's among them. */
const lookup = (asks = []) => async (asked) => {
  asks.push(asked.year ?? null);
  return { ok: true, data: HELD.filter((s) => !asked.year || seasonOf(s) === asked.year).slice(0, asked.limit) };
};
const refs = (answer) => answer.data.map((s) => s.ref);

test("shows still to come and shows without results are left out, newest first", async () => {
  assert.deepEqual(refs(await pastShows(lookup(), {}, 6, TODAY)), ["e", "b", "c"]);
  assert.deepEqual(refs(await pastShows(lookup(), {}, 2, TODAY)), ["e", "b"]);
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

/** A lookup that holds one rodeo a day, filed by season, and `ahead` of them after today. */
const daily = (today, ahead) => async (asked) => {
  const rows = [];
  for (let day = Date.parse(today) + ahead * 86_400_000; day >= Date.parse("2025-10-01"); day -= 86_400_000) rows.push(show(String(day), new Date(day).toISOString().slice(0, 10)));
  return { ok: true, data: rows.filter((s) => !asked.year || seasonOf(s) === asked.year).slice(0, asked.limit) };
};

test("a rodeo since October is found under next year's season", async () => {
  const none = await pastShows(daily(TODAY, 20), {}, 3, TODAY);
  assert.deepEqual([none.data.map((s) => s.start_date), none.mayMiss], [["2026-12-27", "2026-12-26", "2026-12-25"], false]);
  assert.equal((await pastShows(daily(TODAY, 20), { year: 2026 }, 3, TODAY)).data[0].start_date, "2026-12-27");
  const january = await pastShows(daily("2027-01-10", 20), { year: 2027 }, 60, "2027-01-10");
  assert.equal(january.data[0].start_date, "2027-01-10");
});

test("a list full of shows to come says that the newest may be missing", async () => {
  for (const [asked, today] of [[{}, TODAY], [{ year: 2026 }, TODAY], [{ year: 2027 }, TODAY], [{}, "2027-07-15"], [{ year: 2027 }, "2027-07-15"]])
    assert.equal((await pastShows(daily(today, 77), asked, 6, today)).mayMiss, true, `${JSON.stringify(asked)} ${today}`);
  assert.equal((await pastShows(daily(TODAY, 77), { year: 2025 }, 6, TODAY)).mayMiss, false);
});

test("a show filed under next year without a date is left out", async () => {
  const find = async (asked) => ({ ok: true, data: asked.year === 2027 ? [show("x", null)] : asked.year === 2026 ? [show("y", null)] : [] });
  assert.deepEqual(refs(await pastShows(find, {}, 6, TODAY)), ["y"]);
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
