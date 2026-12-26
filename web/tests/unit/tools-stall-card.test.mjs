// Unit tests for the stall card: its text, what a card starts from, old choices kept on a phone, and the QR code.
// node --test tests/unit/tools-stall-card.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CARD_MOST, QR_TEXT_LIMIT, buildCard, cardText, feedLine, knownChoices, medLine, phoneChoices, qrValue, sameChoices, startChoices,
} from "../../src/features/tools/domain/stall-card.ts";

const source = {
  horse: { callName: "Pepper", registeredName: "Docs Pepper Bar" },
  contacts: ["a", "b", "c", "d"].map((id) => ({ id, name: `Person ${id}`, phone: "555-0100" })),
  vets: [{ id: "v1", name: "Dr. Field" }, { id: "v2", name: "Dr. Other" }],
  feeding: ["Morning: hay"], medications: ["Bute, twice a day"],
};
const saved = { contactIds: ["d", "gone"], vetId: "gone", notes: "Kicks", showFeeding: false, showMedications: true, qr: "page" };

test("stall card text holds the essentials and stays short", () => {
  const t = cardText({
    callName: "Pepper", registeredName: "Docs Pepper Bar", breed: "Quarter Horse", color: "Bay", foalYear: 2015,
    contacts: [{ name: "Owner", relation: "owner", phone: "555-0100" }],
    vet: { name: "Dr. Vet", business: "Valley Equine", phone: "555-0101", afterHours: "555-0102" },
    feeding: [feedLine({ feedingTime: "morning", product: "Grass hay", amount: 2, unit: "flakes", soaked: true })],
    medications: [medLine({ drug: "Bute", dose: 1, doseUnit: "g", route: "oral", everyHours: 12 })], notes: "No penicillin",
  });
  assert.match(t, /HORSE: Pepper \(Docs Pepper Bar\)/);
  assert.match(t, /Owner \(owner\): 555-0100/);
  assert.match(t, /after hours 555-0102/);
  assert.match(t, /Morning: Grass hay 2 flakes \(soaked\)/);
  assert.match(t, /Bute 1 g by mouth, twice a day/);
  assert.match(t, /ALLERGIES \/ NOTES: No penicillin/);
  assert.ok(cardText({ callName: "X", contacts: [], feeding: ["a".repeat(3000)], medications: [] }).length <= QR_TEXT_LIMIT);
});

test("a card with nothing saved starts from the first contacts and this horse's vet", () => {
  const c = startChoices(null, source);
  assert.equal(c.contactIds.length, CARD_MOST.contactsToStart);
  assert.equal(c.vetId, "v1"); assert.equal(c.showFeeding, true); assert.equal(c.qr, "text");
});

test("a saved card drops contacts and a vet that were removed", () => {
  assert.deepEqual(startChoices(saved, source), { ...saved, contactIds: ["d"], vetId: null });
});

test("old choices kept on a phone are taken over, and anything odd is ignored", () => {
  const base = startChoices(null, source);
  const old = knownChoices(phoneChoices(JSON.stringify({ picked: ["b", "zz"], vetId: "", notes: "No penicillin" }), base), source);
  assert.deepEqual(old, { ...base, contactIds: ["b"], vetId: null, notes: "No penicillin" });
  assert.equal(phoneChoices(null, base), null);
  assert.equal(phoneChoices("not json", base), null);
  assert.equal(phoneChoices("5", base), null);
});

test("unsaved changes: order and spaces around notes don't count", () => {
  const base = startChoices(null, source);
  assert.ok(sameChoices(base, { ...base, contactIds: [...base.contactIds].reverse(), notes: " " }));
  assert.ok(!sameChoices(base, { ...base, showMedications: false }));
});

test("the card shows what is chosen", () => {
  const card = buildCard(source, startChoices(saved, source));
  assert.deepEqual(card.contacts.map((c) => c.id), ["d"]);
  assert.equal(card.vet, null); assert.deepEqual(card.feeding, []); assert.equal(card.medications.length, 1);
});

test("QR code: the card's text, the horse's page, or none", () => {
  const c = startChoices(null, source), card = buildCard(source, c), url = "https://example.com/horses/a-1";
  assert.equal(qrValue(c, card, url, true), cardText(card));
  assert.equal(qrValue({ ...c, qr: "page" }, card, url, true), url);
  assert.equal(qrValue({ ...c, qr: "page" }, card, "", true), null);
  assert.equal(qrValue({ ...c, qr: "none" }, card, url, true), null);
  assert.equal(qrValue(c, card, url, false), null); // switched off by Admin
});
