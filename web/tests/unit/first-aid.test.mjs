// First-aid guides: every guide has do now, don't, red flags, what to tell the vet and sources; the kit counts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FIRST_AID, KIT, kitStatus, topicBySlug } from "../../lib/first-aid.ts";

const WANTED = ["colic", "choke", "wounds", "puncture", "eye-injury", "tying-up", "heat-stress", "laminitis", "fracture", "cast", "bleeding", "burns", "snake-bite", "allergic-reaction", "foaling", "trailer-accident"];

test("every wanted guide exists with all five parts", () => {
  for (const slug of WANTED) {
    const t = topicBySlug(slug);
    assert.ok(t, slug);
    assert.ok(t.doNow.length >= 3 && t.dont.length >= 2 && t.callVet.length >= 1 && t.tellVet.length >= 2, slug);
    assert.ok(t.sources.length >= 1 && t.sources.every((s) => s.href.startsWith("https://")), slug);
    assert.ok(t.sourceNote.length > 20, slug);
  }
  assert.equal(new Set(FIRST_AID.map((t) => t.slug)).size, FIRST_AID.length);
});

test("guides that no vet school page backs say so in plain words", () => {
  for (const slug of ["cast", "burns", "allergic-reaction", "trailer-accident"]) assert.match(topicBySlug(slug).sourceNote, /^General advice: .*not from a vet school/, slug);
});

test("numbers in the guides match the sourced lines", () => {
  assert.match(topicBySlug("colic").callVet.join(" "), /over 60/);
  assert.match(topicBySlug("heat-stress").callVet.join(" "), /103/);
  assert.match(topicBySlug("heat-stress").doNow.join(" "), /101 to 102/);
  assert.match(topicBySlug("foaling").doNow.join(" "), /1 to 2 hours/);
  assert.match(topicBySlug("foaling").callVet.join(" "), /2 hours/);
  assert.match(topicBySlug("foaling").callVet.join(" "), /3 hours/);
  assert.match(topicBySlug("snake-bite").dont.join(" "), /tourniquet/);
  assert.match(topicBySlug("eye-injury").dont.join(" "), /chlorhexidine/);
});

test("no guide uses the banned name", () => {
  assert.doesNotMatch(JSON.stringify(FIRST_AID) + JSON.stringify(KIT), /yalls/i);
});

test("kit status counts what is ticked", () => {
  assert.equal(kitStatus([]).have, 0);
  assert.equal(kitStatus([]).missing.length, KIT.length);
  assert.equal(kitStatus(KIT.map((k) => k.id)).missing.length, 0);
  assert.equal(kitStatus(["thermo", "nope"]).have, 1);
  assert.ok(new Set(KIT.map((k) => k.id)).size === KIT.length);
});
