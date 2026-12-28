// A parent is never named from memory, and "how do I" questions are answered from the app's own Help page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { parentLines } from "../../src/features/chat-ai/domain/parents.ts";
import { adminLimitNote } from "../../src/features/chat-ai/domain/plan-note.ts";
import { prompts } from "./chat-check-rules.mjs";
import { matchArticles } from "../../src/core/help/match-articles.ts";

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
// The articles the Help page and the AI both start with, as the change file writes them into the table staff edit.
const sql = read("supabase/migrations/20261228000300_horsegpt_suggestions_help.sql");
const TEXT = "'((?:[^']|'')*)'";
const ARTICLES = [...sql.matchAll(new RegExp(`^  \\('([\\w-]+)', '\\w+', \\d+, true, (?:${TEXT}|null), ${TEXT}, ${TEXT}, `, "gm"))]
  .map((m) => ({ id: m[1], title: m[3].replaceAll("''", "'"), words: m[4] }));

test("each horse in a pedigree is written with its own two parents", () => {
  const rows = [["S", "Sire One"], ["D", "Dam One"], ["SS", "Grandsire"], ["SD", "Granddam"], ["SDS", "Far Sire"]]
    .map(([path, ancestor_name]) => ({ path, ancestor_name }));
  assert.deepEqual(parentLines("Test Colt", rows), [
    "Test Colt: sire Sire One, dam Dam One",
    "Sire One: sire Grandsire, dam Granddam",
    "Granddam: sire Far Sire, dam not in our records",
  ]);
  assert.deepEqual(parentLines("Test Colt", []), []);
});

test("the parent rule goes with every question, whatever words it uses", () => {
  assert.match(prompts["chat.parents"], /Never name one from memory/);
  assert.match(read("src/features/chat-ai/services/system-prompt.ts"), /livePrompt\("chat\.parents"\)[\s\S]*return main .* \+ parents;/);
  assert.match(read("src/features/chat-ai/services/chat-route.ts"), /instructions\(\[await systemPrompt\(/);
});

test("the other parent is looked up when a saved fact holds only one", () => {
  const code = read("src/features/chat-ai/services/saved-research-for.ts");
  assert.match(code, /\.\.\.strong, \.\.\.\(await otherParents\(strong\)\)/);
});

test("app questions find the right Help article, horse questions find none", () => {
  assert.ok(ARTICLES.length > 10);
  const first = (q) => matchArticles(q, ARTICLES)[0]?.id;
  assert.equal(first("How do I delete my data?"), "data");
  assert.equal(first("How do I report a page that looks fake?"), "report");
  assert.equal(first("How do I set up my profile?"), "setup");
  assert.equal(first("How do I invite a friend?"), "invite");
  assert.ok(matchArticles("Can I make a page for my kid who rides?", ARTICLES).some((a) => a.id === "young-riders"));
  for (const q of ["What barrel horse suits my kid?", "Who is the dam of Test Colt?", "What does 4D mean in barrel racing?", "How much hay should I feed?"]) assert.equal(first(q), undefined, q);
});

test("a button never stands in for the answer", () => {
  const code = read("src/features/chat-ai/services/tools-howto.ts");
  assert.match(code, /return \{ shown: a\.label, note: BUTTON_IS_NOT_THE_ANSWER \}/);
  assert.match(code, /BUTTON_IS_NOT_THE_ANSWER = "[^"]*answer their whole question in words/);
});

test("every screen the AI can open exists", () => {
  const links = [...read("src/features/chat-ai/domain/chat-tools-shared.ts").matchAll(/href: "(\/[^"]*)"/g)].map((m) => m[1]);
  const at = (href) => ["(app)/", ""].some((g) => existsSync(new URL(`../../app/${g}${href.slice(1)}/page.tsx`, import.meta.url)));
  assert.deepEqual(["/support/data", "/safety", "/plans", "/support/new", "/help"].filter((h) => !links.includes(h) || !at(h)), []);
});

test("an admin is told the real limit", () => assert.match(adminLimitNote(200), /200 questions/));

test("how to make a farm page is answered from the Help page, not guessed", () => {
  assert.equal(matchArticles("How do I make a page for my farm?", ARTICLES)[0].id, "make-page");
});
