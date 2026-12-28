// Directory and Services: a public listing shown the way its business wants it, with hidden facts gone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({ resolve: (spec, ctx, next) => next(spec.startsWith("@/") ? new URL(`../../${spec.slice(2)}.ts`, import.meta.url).href : spec, ctx) });
const { withOwnFacts } = await import("../../src/features/directory-services/domain/own-facts.ts");
const { FACTS } = await import("../../src/features/directory-services/domain/words.ts");

const listing = {
  name: "Sample Hill Farrier", city: "Sampleton", state: "CO", closed: false, hours: "Weekdays",
  phone: "555-0100", phones: ["555-0100", "555-0101"], emails: ["old@sample.example"], address: "1 Sample Rd", lat: 39.7, lng: -105, geo_precision: "street",
  people: [{ name: "Pat Sample", role: "Owner" }], google_rating: 4.8, google_reviews: 31, description: "Shoeing.", links: { facebook: ["https://sample.example/f"] },
};
const own = (o = {}) => ({ hidden_facts: [], phone: null, email: null, address: null, hours: [], hours_note: null, comes_to_you: false, closed: false, ...o });
const shown = (o) => withOwnFacts(listing, own(o));

test("a business with no page of its own is shown as listed", () => {
  assert.equal(withOwnFacts(listing, null), listing);
  assert.deepEqual(shown(), listing);
});

test("every fact offered for hiding really takes something off the page", () => {
  for (const [key, label] of FACTS) assert.notDeepEqual(shown({ hidden_facts: [key] }), listing, label);
});

test("a hidden fact stays gone even when the business typed its own", () => {
  const l = shown({ hidden_facts: ["phone", "email", "address"], phone: "555-0199", email: "pat@sample.example", address: "2 Sample Rd" });
  assert.deepEqual([l.phone, l.phones, l.emails, l.address, l.lat, l.lng, l.geo_precision], [null, [], [], null, null, null, null]);
});

test("hiding the map keeps the street address", () => {
  const l = shown({ hidden_facts: ["map"] });
  assert.deepEqual([l.address, l.lat, l.lng], ["1 Sample Rd", null, null]);
});

test("a business that comes to you shows no address or pin, but keeps its town", () => {
  const l = shown({ comes_to_you: true, address: "2 Sample Rd" });
  assert.deepEqual([l.address, l.lat, l.lng, l.city, l.state], [null, null, null, "Sampleton", "CO"]);
});

test("their own phone and email come first, listed once", () => {
  const l = shown({ phone: "555-0101", email: "pat@sample.example" });
  assert.equal(l.phone, "555-0101");
  assert.deepEqual(l.phones, ["555-0101", "555-0100"]);
  assert.deepEqual(l.emails, ["pat@sample.example", "old@sample.example"]);
});

test("their hours win: set times first, then their note, then the listing", () => {
  assert.equal(shown({ hours: [{ dow: 1, start: "08:00", end: "12:00" }], hours_note: "Call" }).hours, "Mon 8 AM-12 PM");
  assert.equal(shown({ hours_note: "By text" }).hours, "By text");
  assert.equal(shown().hours, "Weekdays");
});

test("closed by either the listing or the business means closed", () => {
  assert.equal(shown({ closed: true }).closed, true);
  assert.equal(withOwnFacts({ ...listing, closed: true }, own()).closed, true);
});
