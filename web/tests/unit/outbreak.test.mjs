// Outbreak alerts: nearby states, sorting, "last checked", disease pages, and the decision not to import.
import { test } from "node:test";
import assert from "node:assert/strict";
import { NEIGHBORS, statesNear, sortAlerts, forDisease, lastChecked, checkedWords, DISEASES, diseaseBySlug, diseaseForAlert, FEED_DECISION, TRAVEL_NOTE } from "../../lib/outbreak.ts";
import { US_STATES } from "../../src/core/config/states.ts";

test("neighbors are real states and the borders are mutual", () => {
  const codes = new Set(US_STATES.map(([c]) => c));
  for (const [s, ns] of Object.entries(NEIGHBORS)) {
    assert.ok(codes.has(s), s);
    for (const n of ns) { assert.ok(codes.has(n), `${s}-${n}`); assert.ok(NEIGHBORS[n].includes(s), `${s} and ${n} should border each other`); }
  }
  for (const c of codes) assert.ok(c in NEIGHBORS, `missing ${c}`);
});

test("nearby states: own state first, optional neighbors", () => {
  assert.deepEqual(statesNear("tx"), ["TX", "AR", "LA", "NM", "OK"]);
  assert.deepEqual(statesNear("TX", false), ["TX"]);
  assert.deepEqual(statesNear("HI"), ["HI"]);
  assert.deepEqual(statesNear("ZZ"), ["ZZ"]);
});

const A = (o) => ({ id: o.id, disease: "Strangles", state: "TX", county: null, reportedOn: "2026-11-01", title: o.id, sourceName: "Texas Animal Health Commission", sourceUrl: "https://x.test/" + o.id, addedOn: null, ...o });

test("alerts sort newest first, own state first on a tie", () => {
  const s = sortAlerts([A({ id: "a", reportedOn: "2026-11-01", state: "OK" }), A({ id: "b", reportedOn: "2026-11-01", state: "TX" }), A({ id: "c", reportedOn: "2026-11-05", state: "OK" })], "TX");
  assert.deepEqual(s.map((x) => x.id), ["c", "b", "a"]);
});

test("filter by disease and last checked", () => {
  const l = [A({ id: "a", disease: "EHV-1", addedOn: "2026-11-02" }), A({ id: "b", disease: "Strangles", addedOn: "2026-12-01" })];
  assert.equal(forDisease(l, "ehv").length, 1);
  assert.equal(forDisease(l, "").length, 2);
  assert.equal(lastChecked(l), "2026-12-01");
  assert.equal(lastChecked([]), null);
  assert.equal(lastChecked([A({ id: "z" })]), null);
  assert.match(checkedWords(l[0]), /Last checked 2026-11-02/);
  assert.match(checkedWords(A({ id: "z" })), /not on file/);
});

test("every disease page has all parts, cited sources and EDCC", () => {
  const want = ["strangles", "ehv-1", "eia", "west-nile", "eee", "vesicular-stomatitis", "influenza", "rabies", "piroplasmosis"];
  for (const slug of want) {
    const d = diseaseBySlug(slug);
    assert.ok(d, slug);
    for (const k of ["signs", "spread", "vaccine", "quarantine", "travel"]) assert.ok(d[k].length >= 1, `${slug} ${k}`);
    assert.ok(d.vetNow.length > 10);
    assert.ok(d.sources.every((s) => s.href.startsWith("https://") && s.checked), slug);
    assert.ok(d.sources.some((s) => /equinediseasecc\.org/.test(s.href)), `${slug} cites EDCC`);
  }
  assert.equal(DISEASES.length, want.length);
});

test("sourced numbers on the disease pages", () => {
  assert.match(diseaseBySlug("ehv-1").quarantine.join(" "), /28 days/);
  assert.match(diseaseBySlug("ehv-1").signs.join(" "), /101\.5/);
  assert.match(diseaseBySlug("eia").quarantine.join(" "), /200 yards/);
  assert.match(diseaseBySlug("vesicular-stomatitis").signs.join(" "), /2 to 8 days/);
  assert.match(diseaseBySlug("eee").signs.join(" "), /102\.5 to 104\.5/);
  assert.match(diseaseBySlug("west-nile").vaccine.join(" "), /4 to 6 weeks/);
  assert.match(diseaseBySlug("piroplasmosis").signs.join(" "), /10 to 30 days/);
  assert.match(diseaseBySlug("strangles").gaps, /don't have a trusted number/);
});

test("alert names find their disease page", () => {
  assert.equal(diseaseForAlert("EHV-1 neurologic").slug, "ehv-1");
  assert.equal(diseaseForAlert("Strangles").slug, "strangles");
  assert.equal(diseaseForAlert("West Nile virus").slug, "west-nile");
  assert.equal(diseaseForAlert("Eastern equine encephalitis").slug, "eee");
  assert.equal(diseaseForAlert("Vesicular stomatitis").slug, "vesicular-stomatitis");
  assert.equal(diseaseForAlert("Equine influenza").slug, "influenza");
  assert.equal(diseaseForAlert("Coggins positive").slug, "eia");
  assert.equal(diseaseForAlert("Something else"), null);
});

test("alerts are added by hand and the words say why", () => {
  assert.equal(FEED_DECISION.built, false);
  assert.match(FEED_DECISION.words, /by hand/);
  assert.match(TRAVEL_NOTE, /don't list each state's rules/);
});
