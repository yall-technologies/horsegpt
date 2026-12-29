// Facts are learned from every page an answer read, once, after the answer.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { allPages } from "../../src/features/chat-ai/domain/pages-read.ts";

const page = (n) => ({ title: `Page ${n}`, url: `https://example.test/${n}`, text: "words" });

test("two searches that found the same page make it one page", () => {
  const all = allPages([{ hits: [page(1), page(2)], ids: new Map([[page(1).url, "a"]]) }, { hits: [page(2), page(3)], ids: new Map([[page(3).url, "c"]]) }]);
  assert.deepEqual(all.hits.map((h) => h.title), ["Page 1", "Page 2", "Page 3"]);
  assert.deepEqual([...all.ids.values()], ["a", "c"]);
  assert.deepEqual(allPages([]).hits, []);
});

test("nothing learns facts while the answer is still being written", () => {
  const read = (f) => readFileSync(new URL(`../../src/features/chat-ai/services/${f}`, import.meta.url), "utf8");
  assert.doesNotMatch(read("tools-research.ts"), /learnFacts\(/);
  assert.match(read("chat-route.ts"), /finished\.then\(learned\)/);
});
