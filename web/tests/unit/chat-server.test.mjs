// Unit tests for the chat server helpers: cost, citations, search filter, labels, app-record questions.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { estimateCostUsd, capUsd, priceFor, modelName, monthStartUtc } from "../../src/core/ai/cost.ts";
import { tidyCitations } from "../../src/features/chat-ai/domain/citations.ts";
import { relevantHits } from "../../src/core/ai/search-filter.ts";
import { memberLabel } from "../../src/core/ai/model-route.ts";

const PRICES = JSON.parse(readFileSync(new URL("../../supabase/migrations/20261224230300_horsegpt_ai_answer_checks.sql", import.meta.url), "utf8").match(/value = '(\{"gpt.*?\}\})'::jsonb/)[1]);

test("cost uses the price table and never invents a price", () => {
  assert.equal(modelName("ollama/glm-5.4 (backup key)"), "glm-5.4");
  assert.equal(estimateCostUsd("ollama/glm-5.4", 1_000_000, 1_000_000, PRICES), 5.8);
  assert.equal(estimateCostUsd("ollama/unknown-model", 5000, 5000, PRICES), 0);
  assert.equal(estimateCostUsd("ollama/deepseek-v4.1-flash", 1_000_000, 1_000_000, PRICES), 1.5);
  assert.equal(estimateCostUsd("ollama/gemma4:31b", 5798, 7111, PRICES).toFixed(6), "0.003656");
  assert.equal(priceFor("x", { x: { in: 1, out: 2 } })?.out, 2);
  assert.equal(priceFor("x", "not a table"), null);
});

test("cap: admin setting, then env, then 500", () => {
  assert.equal(capUsd(null, undefined), 500);
  assert.equal(capUsd(null, "120"), 120);
  assert.equal(capUsd(80, "120"), 80);
  assert.equal(capUsd("x", "abc"), 500);
  assert.equal(monthStartUtc(new Date("2026-12-16T10:00:00Z")), "2026-12-01T00:00:00.000Z");
});

test("citations: dedupe, renumber in order cited, rewrite markers, drop uncited", () => {
  const cites = [
    { id: 1, label: "Royal Crown 2026", href: "https://a.com/x" },
    { id: 2, label: "Other", href: "https://b.com/y" },
    { id: 3, label: "Royal Crown 2026", href: "https://www.a.com/z" },
    { id: 14, label: "Last", href: "https://c.com/" },
    { id: 5, label: "Never cited", href: "https://d.com/" },
  ];
  const r = tidyCitations("Won [14]. Then [3, 2] and again [1].", cites);
  assert.equal(r.text, "Won [1]. Then [2, 3] and again [2].");
  assert.deepEqual(r.citations.map((c) => [c.id, c.label]), [[1, "Last"], [2, "Royal Crown 2026"], [3, "Other"]]);
});

test("citations: unknown numbers vanish, links are left alone", () => {
  const r = tidyCitations("See [9] and [text](http://x.com) [1]", [{ id: 1, label: "A", href: "https://a.com" }]);
  assert.equal(r.text, "See and [text](http://x.com) [1]");
});

test("search filter drops pages that share no word with the question", () => {
  const hits = [
    { title: "2026 NFR results", url: "https://a.com", text: "world champions" },
    { title: "Futurity payouts", url: "https://b.com", text: "juvenile stakes" },
  ];
  assert.deepEqual(relevantHits(hits, ["2026 NFR world champions"]).map((h) => h.url), ["https://a.com"]);
  assert.equal(relevantHits(hits, ["is it"]).length, 2);
});

test("members see HorseGPT Fast or Deep", () => {
  const labels = { fast: "Preset A", deep: "Preset B" };
  assert.equal(memberLabel("deep", labels), "Preset B");
  assert.equal(memberLabel(undefined, labels), "Preset A");
  assert.equal(memberLabel("deep", { fast: "Preset A", deep: null }), "Preset A");
});

test("no source file embeds web_sources from known_facts (two links between them)", () => {
  for (const f of readdirSync("lib").filter((x) => x.endsWith(".ts"))) {
    const t = readFileSync(`lib/${f}`, "utf8");
    assert.ok(!/select\([^)]*web_sources\s*[(!]/.test(t), `${f} embeds web_sources`);
  }
});

test("event page: a 'live' tag on a future event is not shown as Live now", async () => {
  const { eventPhase } = await import("../../lib/event-status.ts");
  assert.equal(eventPhase({ startsOn: "2027-01-15", endsOn: "2027-01-17" }, new Date("2026-12-16T10:00:00Z")), "upcoming");
});
