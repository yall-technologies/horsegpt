// A parent is never named from memory, and "how do I" questions are answered from the app's own Help page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { asksParents, parentLines, PARENT_RULE } from "../../src/features/chat-ai/domain/parents.ts";
import { adminLimitNote } from "../../src/features/chat-ai/domain/plan-note.ts";
import { matchArticles } from "../../src/core/help/match-articles.ts";
import { withoutLookupCode } from "../../src/core/ai/written-answer.ts";

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const page = read("src/core/help/help-articles.tsx");
const ARTICLES = [...page.matchAll(/\{ id: "([\w-]+)", group: "[^"]+", title: "([^"]+)", words: "([^"]+)"/g)]
  .map((m) => ({ id: m[1], title: m[2], words: m[3] }));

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

test("the parent rule goes with questions about parents, in English and Spanish, and not with others", () => {
  for (const q of ["Who is the dam of Test Colt?", "Show me the pedigree of Test Colt", "¿Quién es el padre de Test Colt?"]) assert.ok(asksParents(q), q);
  for (const q of ["What does 4D mean?", "How much hay does a 1,100 lb horse need?", "Is the Amsterdam show open?"]) assert.ok(!asksParents(q), q);
  assert.match(PARENT_RULE, /Never name one from memory/);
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
  for (const q of ["Who is the dam of Test Colt?", "What does 4D mean in barrel racing?", "How much hay should I feed?"]) assert.equal(first(q), undefined, q);
});

test("every screen the AI can open exists", () => {
  const links = [...read("src/features/chat-ai/domain/chat-tools-shared.ts").matchAll(/href: "(\/[^"]*)"/g)].map((m) => m[1]);
  const at = (href) => ["(app)/", ""].some((g) => existsSync(new URL(`../../app/${g}${href.slice(1)}/page.tsx`, import.meta.url)));
  assert.deepEqual(["/support/data", "/safety", "/plans", "/support/new", "/help"].filter((h) => !links.includes(h) || !at(h)), []);
});

test("an admin is told the real limit, and lookup leftovers never show", () => {
  assert.match(adminLimitNote(200), /200 questions/);
  assert.equal(withoutLookupCode("Paid 40% [no match]. Next [1]"), "Paid 40% . Next [1]");
  assert.equal(withoutLookupCode("Paid 40% [no ma"), "Paid 40% ");
});
