// Faults found on the first signed-in look at the live site: the question of the day, names that are ours alone, and a lookup that failed once (made-up names).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { askAgain, RecordsFault } from "../../lib/ask-again.ts";
import { readRules } from "../../lib/best-results.ts";
import { newestYear } from "../../lib/sales/latest.ts";
import { sourceWords } from "../../lib/source-words.ts";
import { questionFrom, showsToAsk } from "../../src/features/results-standings/domain/daily-question.ts";

const show = (ref, more) => ({ src: "barrel", ref, name: `Show ${ref}`, discipline: "Barrel racing", start_date: "2026-05-01", results: 40, ...more });
test("the question comes from a barrel race that has run and has results, never from one still ahead", () => {
  const all = [show("ahead", { start_date: "2026-12-31" }), show("empty", { results: null }), show("none", { results: 0 }), show("undated", { start_date: null }), show("poles", { discipline: "Poles" }), show("a"), show("b"), show("a")];
  const asked = (day) => showsToAsk(day, "Barrel racing", all).map((s) => s.ref);
  assert.deepEqual(asked("2026-06-01").sort(), ["a", "b"]);
  assert.deepEqual(asked("2026-06-01"), asked("2026-06-01"), "the day decides the order, so everybody gets the same show");
  assert.ok(asked("2027-01-01").includes("ahead"), "once it has run it can be asked");
  assert.deepEqual(showsToAsk("2026-06-01", "Barrel racing", []), []);
});

const won = (class_name, time_sec) => ({ class_name, go_round: null, place: "1", time_sec, score: null, money: 100, horse: null, rider: "R" });
const RULES = readRules({ fastest: "Barrel racing (from 11); Poles (from 12); Breakaway roping (from 1.2); Goat tying", highest: "", lowest: "", skip: "" });
test("a barrel show's roping, poles and goats aren't asked, whatever the class is called", () => {
  const sport = { name: "Barrel racing", rules: RULES };
  const pick = (lines) => questionFrom("2026-01-01", show("1"), lines, sport)?.question.class_name ?? null;
  assert.equal(pick([won("Open Breakaway", 1.9), won("Pole bending 2D", 20.1), won("Youth", 15.4)]), "Youth");
  assert.equal(pick([won("Ladies goat tying", 11.5), won("Open Breakaway", 1.9)]), null);
  assert.equal(questionFrom("2026-01-01", show("1"), [won("Open", 15.4)], { name: "Barrel racing", rules: readRules({ fastest: "", highest: "", lowest: "", skip: "" }) }).question.class_name, "Open", "no rule set in Admin leaves nothing out");
});

test("a source reads as members know it, without our note on where a copy is kept", () => {
  assert.equal(sourceWords("Sample show results (already in sample-backend raw.some_table)"), "Sample show results");
  assert.equal(sourceWords('Sample results (already in sample-backend raw."45col")'), "Sample results");
  assert.equal(sourceWords("Sample results (PDF per class)"), "Sample results (PDF per class)");
  assert.deepEqual([sourceWords(null), sourceWords("(copy in raw.table)")], [null, null]);
});

test("a lookup that met a fault is asked once more, and a plain no is not", async () => {
  const fault = () => new Error("500", { cause: new RecordsFault() });
  let asked = 0;
  assert.equal(await askAgain(async () => { asked += 1; if (asked === 1) throw fault(); return "found"; }), "found");
  assert.equal(asked, 2);
  asked = 0;
  await assert.rejects(askAgain(async () => { asked += 1; throw fault(); }), /500/);
  assert.equal(asked, 2, "never a third time");
  asked = 0;
  await assert.rejects(askAgain(async () => { asked += 1; throw new Error("403"); }), /403/);
  assert.equal(asked, 1);
});

// Staff screens and the legal pages may name the company; the names of tables, folders and switches are never shown.
const MAY = [/^app\/\(app\)\/admin\//, /\/admin-cash-page\.tsx$/, /\/nav-pillars\.ts$/, /\/switches\.ts$/, /\/legal-pages\.json$/, /\/legal-index-page\.tsx$/];
const NOTE = /^\s*(?:\/\/|\*|\/\*|\{\/\*)/;
const NAME = /\bYalls?\b(?![-_])|\bYallsify\b/;
const CHOSEN = /\bYalls (?:Cash|Affiliates)\b|\bAfiliados de Yalls\b/g; // the owner's names for the wallet and the invite earnings program
const NOT_WORDS = /"status": "[^"]*"/g; // the app list's own build notes
// The Ranch Sites app keeps its old name in the app list until scripts/blueprint/store.py changes in its own pull request. Take this line out then.
const OLD_TILE = /"storeName": "Yallsify"/;
function* files(dir) {
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    const at = join(dir, f.name);
    if (f.isDirectory()) yield* files(at);
    else if (/\.(tsx?|json)$/.test(f.name)) yield at;
  }
}
// Answers like the sale records do: a page past the end has no rows, so it has no total either.
const salesOf = (counts) => async ({ year, limit = 25, offset = 0 }) => {
  const rows = Array.from({ length: counts[year] ?? 0 }, (_, i) => `${year}-${i}`).slice(offset, offset + limit);
  return { state: "ok", rows, total: rows.length ? counts[year] : 0 };
};
test("every page of the newest sales is of the same year, also in January before the first sale", async () => {
  const page = async (counts, offset) => (await newestYear(salesOf(counts), 2027, { limit: 25, offset })).rows;
  const january = { 2026: 60 };
  assert.equal((await page(january, 0))[0], "2026-0");
  assert.equal((await page(january, 25))[0], "2026-25", "page 2 goes on where page 1 stopped");
  assert.deepEqual((await page(january, 50)).length, 10);
  const spring = { 2027: 30, 2026: 60 };
  assert.equal((await page(spring, 25))[0], "2027-25");
  assert.deepEqual(await page(spring, 50), [], "past the end of this year never turns into last year");
  const down = await newestYear(async () => ({ state: "error", rows: [], total: 0 }), 2027, { offset: 25 });
  assert.equal(down.state, "error");
});

test("no member screen shows the company's name, only the wallet's and the earnings program's", () => {
  const web = new URL("../../", import.meta.url).pathname;
  const found = ["app", "components", "lib", "src"].flatMap((d) => [...files(join(web, d))]).map((f) => [relative(web, f), f]).filter(([at]) => !MAY.some((m) => m.test(at)))
    .flatMap(([at, f]) => readFileSync(f, "utf8").split("\n").flatMap((l, i) => (!NOTE.test(l) && NAME.test(l.replace(NOT_WORDS, "").replace(OLD_TILE, "").replace(CHOSEN, "").replace(/\s\/\/ .*$/, "")) ? [`${at}:${i + 1}`] : [])));
  assert.deepEqual(found, []);
});
