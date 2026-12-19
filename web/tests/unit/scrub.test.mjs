// The AI training scrub (lib/ai-training/scrub.ts): what an adult's and a teen's entry become, and that nothing links back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { scrubForTraining, cleanText } from "../../src/features/accounts-signin/domain/training-scrub.ts";

export const TEEN_RESULT = {
  kind: "result",
  fields: {
    record_id: "6f1c2a90-1111-4c55-9a77-2d4c1e0b9a10", user_id: "0b7d9e44-2222-4a1b-8c3d-5e6f7a8b9c0d", member_no: 10482,
    rider_name: "Sample Teen Rider", email: "teen.rider@example.test", phone: "(555) 201-3344", school: "Sample County High School",
    city: "Sample Town", state: "TX", photo_path: "0b7d9e44/rider-and-horse.jpg",
    notes: "My mom hauled us; call me at 555-201-3344 after practice",
    horse_name: "Sample Fast Mare", sire: "Sample Sire", dam: "Sample Dam", breed: "Quarter Horse", foal_year: 2018,
    event_name: "Sample Youth Barrel Race", event_date: "2026-11-14", discipline: "Barrel racing", division: "1D", time: 15.482, placing: 2, earnings: 350,
  },
};

test("teen (horse_only): only horse and riding info survives; no name, ids, contact, photo, school, town or notes", () => {
  const out = scrubForTraining(TEEN_RESULT, "horse_only");
  assert.ok(out);
  assert.deepEqual(Object.keys(out.fields).sort(), ["breed", "dam", "discipline", "division", "earnings", "event_date", "event_name", "foal_year", "horse_name", "placing", "sire", "state", "time"]);
  // The random example_id can contain "555" by chance; check everything except it.
  const { example_id: _random, ...rest } = out;
  const all = JSON.stringify(rest);
  for (const bad of ["Sample Teen Rider", "teen.rider@", "555", "School", "Sample Town", "rider-and-horse", "10482", "6f1c2a90", "0b7d9e44", "mom"])
    assert.ok(!all.includes(bad), bad);
});

test("never linked back: a new random id each time, no record or member id", () => {
  const a = scrubForTraining(TEEN_RESULT, "horse_only");
  const b = scrubForTraining(TEEN_RESULT, "horse_only");
  assert.notEqual(a.example_id, b.example_id);
  assert.notEqual(a.example_id, TEEN_RESULT.fields.record_id);
  assert.match(a.example_id, /^[0-9a-f-]{36}$/);
});

test("none (opted out, under 13, or teens switched off): nothing is used", () => {
  assert.equal(scrubForTraining(TEEN_RESULT, "none"), null);
});

test("adult (full): direct identifiers dropped, free text kept but cleaned", () => {
  const out = scrubForTraining({ kind: "care", fields: { user_id: "x", first_name: "Pat", email: "pat@example.test", horse_name: "Sample Gelding",
    care_type: "farrier", notes: "Shod all four. Call 555-123-4567 or pat@example.test, 120 Ranch Road" } }, "full");
  assert.equal(out.fields.horse_name, "Sample Gelding");
  assert.equal(out.fields.notes, "Shod all four. Call [phone removed] or [email removed], [address removed]");
  for (const k of ["user_id", "first_name", "email"]) assert.ok(!(k in out.fields), k);
});

test("cleanText removes emails, phone numbers and street addresses", () => {
  assert.equal(cleanText("a@b.co 555.111.2222 42 Oak Lane"), "[email removed] [phone removed] [address removed]");
});
