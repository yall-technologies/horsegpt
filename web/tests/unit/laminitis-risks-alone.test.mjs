// A single risk factor with no signs is never good news: grain is a call right away, and the rest name the risk.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LEVEL_WORDS, RISKS, SIGNS, laminitisCheck, savedWords } from "../../lib/laminitis.ts";
import { DISEASES } from "../../lib/outbreak.ts";

const spanish = JSON.parse(readFileSync(new URL("../../src/core/i18n/es-ui.json", import.meta.url), "utf8"));
const words = (r) => [r.title, r.why, ...r.do, ...(r.named ?? [])];

test("the list still has the 11 risk factors these tests walk through", () => assert.equal(RISKS.length, 11));

for (const risk of RISKS) {
  test(`only "${risk.label}" ticked never says low risk, and reads in Spanish too`, () => {
    const r = laminitisCheck([], [risk.id]);
    assert.doesNotMatch([...words(r), LEVEL_WORDS[r.level], savedWords("Pepper", r)].join(" "), /low risk/i);
    assert.deepEqual(words(r).filter((w) => !spanish[w]), []);
    if (risk.id === "grain") return assert.equal(r.level, "now");
    assert.equal(r.title, "No signs ticked");
    assert.deepEqual(r.named, [risk.label]);
  });
}

test("getting into grain is a call now, alone or with anything else ticked", () => {
  const alone = laminitisCheck([], ["grain"]);
  assert.equal(alone.title, "Call your vet now");
  assert.match(alone.do.join(" "), /away from the feed.*even if your horse looks fine/);
  for (const other of RISKS) assert.equal(laminitisCheck([], ["grain", other.id]).level, "now", other.id);
  for (const sign of SIGNS) assert.equal(laminitisCheck([sign.id], ["grain"]).level, "now", sign.id);
  assert.equal(laminitisCheck([], ["grain"], 1).level, "now");
});

test("flu, West Nile and EEE pages say only what was checked", () => {
  const travel = (slug) => DISEASES.find((d) => d.slug === slug).travel.join(" ");
  assert.match(travel("influenza"), /^USEF-licensed shows/);
  assert.ok(DISEASES.find((d) => d.slug === "influenza").sources.some((s) => /usef\.org/.test(s.href)));
  for (const slug of ["west-nile", "eee"]) assert.match(travel(slug), /^We haven't checked travel limits/);
});
