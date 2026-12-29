// What the chat gives the AI up front, so an answer needs fewer AI calls and fewer words, and never a fact about the wrong name.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { savedNote } from "../../src/features/chat-ai/domain/saved-note.ts";
import { rulesNote } from "../../src/features/chat-ai/domain/rules-note.ts";
import { pagePart } from "../../src/features/chat-ai/domain/page-part.ts";
import { matchBoard } from "../../src/features/chat-ai/domain/match-board.ts";
import { steadyTools } from "../../src/features/chat-ai/domain/tool-scope.ts";
import { citer } from "../../src/features/chat-ai/domain/source-numbers.ts";

const read = (p) => readFileSync(new URL(`../../src/features/chat-ai/${p}`, import.meta.url), "utf8");
const fact = (over) => ({ subject: "Sample Ledger Star", field: "sire", value: "Sample Copper Vale", unit: null, as_of: null, fresh: true, other_values: [], match: 0.75,
  url: "https://example.org/a", title: "Sample page", checked: "2026-12-01", app_path: null, ...over });
const ask = (q, facts) => { const list = []; return { ...savedNote(q, facts, citer(list)), list }; };

test("three fresh full matches answer the question, and the first web search is skipped", () => {
  const r = ask("Sample Ledger Star", [1, 2, 3].map((n) => fact({ field: `win_${n}`, match: 1 })));
  assert.equal(r.answers, true);
  assert.match(r.text, /Answer from these saved facts first/);
  assert.deepEqual(r.list.map((c) => c.id), [101]);
});

test("fewer facts about the named horse are given with their age, and the web is still allowed", () => {
  const r = ask("Who is the sire of Sample Ledger Star?", [fact(), fact({ field: "owner", value: "Sample Ranch", fresh: false })]);
  assert.equal(r.answers, false);
  assert.match(r.text, /sire: Sample Copper Vale, checked 2026-12-01 \[101\]/);
  assert.match(r.text, /owner: Sample Ranch, checked 2026-12-01, may be out of date \[101\]/);
  assert.match(r.text, /exactly the horse, person, event and year asked/);
});

test("a fact that only shares words with the question is never given as an answer", () => {
  const r = ask("Who is the sire of Sample Ledger Star?", [fact({ subject: "Sample Ledger Moon" }), fact({ subject: "2025 Sample Star Futurity" })]);
  assert.deepEqual([r.text, r.answers, r.list], ["", false, []]);
});

test("nothing saved says so once; facts that couldn't be read claim nothing", () => {
  assert.match(ask("Who won the 2026 Sample Derby?", []).text, /holds nothing on them\. Don't call saved_facts with the same words/);
  assert.equal(ask("Who won the 2026 Sample Derby?", null).text, "");
  assert.equal(ask("how is it", []).text, "");
});

test("rulebook parts carry their source number and say what they are", () => {
  const list = [];
  const text = rulesNote("NBHA 4D rule", [{ heading: "Divisions", body: "Sample rule text.", title: "Sample Rulebook", publisher: "NBHA", year: 2026, url: "https://example.org/r" }], citer(list));
  assert.match(text, /Sample Rulebook, 2026, Divisions \(NBHA\) \[101\]: """Sample rule text\."""/);
  assert.equal(list.length, 1);
  assert.equal(rulesNote("x", [], citer(list)), "");
});

test("a long page keeps its start and the one stretch that holds the searched words", () => {
  const table = Array.from({ length: 15 }, (_, i) => `${i + 1}. Sample Rider ${i + 1} $${(20 - i) * 1000}`).join("\n");
  const page = `Sample News. ${"Other words here. ".repeat(300)}\nWPRA barrel standings\n${table}\n${"More filler. ".repeat(300)}`;
  const part = pagePart(page, "WPRA barrel standings", 2500);
  assert.ok(part.length <= 2500);
  assert.ok(part.startsWith("Sample News."));
  assert.ok(part.includes(table), "the table was cut");
  assert.equal(pagePart("short", "x", 2500), "short");
  const end = `${"Other words here. ".repeat(300)}The Cedar Draw champion was Sample Rider`;
  assert.ok(pagePart(end, "Cedar Draw champion", 1000).endsWith("Sample Rider"));
});

test("a question made only of filler words never makes the page cutter guess: the start and the results table stay", () => {
  const filler = "Other words here. ".repeat(300);
  const table = Array.from({ length: 12 }, (_, i) => `${i + 1}. Sample Rider ${i + 1} 17.${100 + i}`).join("\n");
  const ruled = ["| Place | Name | Time |", "| --- | --- | --- |", "| 1 | Sample Rider | 17.1 |", "| 2 | Sample Other | 17.2 |"].join("\n");
  for (const q of ["who was the winner?", "which rider?", "zebra"]) {
    for (const rows of [table, ruled]) {
      const page = `Sample News. ${filler}\nOpen 4D results\n${rows}\nThe winner of another event is named down here. ${filler}`;
      const part = pagePart(page, q, 2500);
      assert.ok(part.length <= 2500 && part.startsWith("Sample News."), q);
      assert.ok(part.includes(`Open 4D results\n${rows}`), `${q}: the table was cut`);
    }
    const plain = `Sample News. ${filler} The winner was Sample Rider. ${filler}`;
    assert.equal(pagePart(plain, q, 2500), plain.slice(0, 2500), `${q}: no table, so only the start`);
  }
});

test("standings come back at once only when one board fits", () => {
  const boards = [{ board: "wpra_barrels", title: "WPRA barrel racing" }, { board: "prca_gb", title: "PRCA Barrel racing" }, { board: "prca_td", title: "PRCA Tie-down roping" }, { board: "eq_reining", title: "Reining" }];
  const pick = (q) => matchBoard(q, boards)?.board ?? null;
  assert.equal(pick("wpra_barrels"), "wpra_barrels");
  assert.equal(pick("WPRA barrel standings"), "wpra_barrels");
  assert.equal(pick("PRCA tie-down roping"), "prca_td");
  for (const q of ["barrel racing", "PRCA", "cutting", "standings", "", "WPRA 2019"]) assert.equal(pick(q), null, q);
});

test("the tools every question gets come first and in the same order, and none is added or lost", () => {
  const built = { add_expense: 1, saved_facts: 2, log_ride: 3, web_search: 4, hidden: 5 };
  const row = (always_on, ai_tools) => ({ tool_key: "k", app_id: "a", enabled: true, risk_tier: "read", always_on, ai_tools });
  const out = steadyTools(built, new Set(["add_expense", "saved_facts", "log_ride", "web_search"]), [row(false, ["add_expense", "log_ride"]), row(true, ["saved_facts", "web_search"])]);
  assert.deepEqual(Object.keys(out), ["saved_facts", "web_search", "add_expense", "log_ride"]);
});

test("the AI's instructions put what never changes first and this question last", () => {
  const route = read("services/chat-route.ts"), start = route.indexOf("const system = [");
  const at = (w) => { const i = route.indexOf(w, start); assert.ok(i > start, w); return i; };
  const order = ["systemPrompt(lang", "specialistNote ?", "notes,", "mine ??", "pageNote(", "appRecords ??", "rulesNote(", "saved.text"].map(at);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.match(read("services/tools-research.ts"), /learnFacts\(wiki\.question, hits,/, "facts are still learned from the whole page");
});
