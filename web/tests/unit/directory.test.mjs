// Unit tests for the business directory helpers.   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { directionsHref, directoryHref, smsHref, isLinkRole, safeWebsite, websiteLabel } from "../../lib/directory-core.ts";

test("only http(s) websites without credentials are shown", () => {
  assert.equal(safeWebsite("https://dm.example/"), "https://dm.example/");
  assert.equal(safeWebsite("http://dm.example"), "http://dm.example/");
  assert.equal(safeWebsite("javascript:alert(1)"), null);
  assert.equal(safeWebsite("https://user:pw@dm.example"), null);
  assert.equal(safeWebsite("not a url"), null);
  assert.equal(safeWebsite(null), null);
});

test("website label is short and readable", () => {
  assert.equal(websiteLabel("https://www.dmstables.example/"), "dmstables.example");
  assert.equal(websiteLabel("https://dm.example/barn/"), "dm.example/barn");
});

test("directory links keep the filters", () => {
  assert.equal(directoryHref({}), "/businesses");
  assert.equal(directoryHref({ q: "double m", state: "TX", page: 2 }), "/businesses?q=double+m&state=TX&page=2");
});

test("only known link roles are accepted", () => {
  assert.ok(isLinkRole("rides_for"));
  assert.ok(!isLinkRole("owner"));
});

test("directions link goes to Google Maps with the address", () => {
  assert.equal(directionsHref({ address: "12 Main St, Dallas, TX 75001", city: "Dallas", state: "TX" }),
    "https://www.google.com/maps/dir/?api=1&destination=12%20Main%20St%2C%20Dallas%2C%20TX%2075001");
  assert.equal(directionsHref({ city: "Dallas", state: "TX" }), "https://www.google.com/maps/dir/?api=1&destination=Dallas%2C%20TX");
  assert.equal(directionsHref({}), null);
});

test("text link and directory links keep service, sort and open", () => {
  assert.equal(smsHref("(555) 123-4567"), "sms:+15551234567");
  assert.equal(directoryHref({ service: "Boarding", sort: "rating", open: true }), "/businesses?service=Boarding&sort=rating&open=1");
});

// Step 3/4 (Dec 16): distances, near-me links, Find a pro -> directory service tags
import { milesText, directoryHref as dHref, PRO_KIND_TO_SERVICE, SERVICES as DIR_SERVICES, PRECISION_TEXT } from "../../lib/directory-core.ts";
test("miles text", () => {
  assert.equal(milesText(null), null);
  assert.equal(milesText(0.5), "under 1 mile away");
  assert.equal(milesText(10), "6.2 miles away");
  assert.equal(milesText(100), "62 miles away");
});
test("near-me and map view stay in directory links", () => {
  assert.equal(dHref({ lat: 35.2, lng: -101.83, mi: 25, view: "map" }), "/businesses?lat=35.2&lng=-101.83&mi=25&view=map");
  assert.equal(dHref({ lat: 35.2, lng: null }), "/businesses");
});
test("every Find a pro kind maps to a real directory service tag", () => {
  for (const [k, v] of Object.entries(PRO_KIND_TO_SERVICE)) if (v) assert.ok(DIR_SERVICES.includes(v), `${k} -> ${v}`);
  assert.equal(Object.keys(PRECISION_TEXT).length, 4);
});

// Type sort (Dec 16 06:25 UTC ask: "does it break them down to what they actually are?")
import { BUSINESS_TYPES, PRO_KIND_TO_TYPE, TYPE_TO_PRO_KIND, PRO_TYPES, isBusinessType, typeLabel } from "../../lib/directory-core.ts";
import { SERVICE_KINDS } from "../../components/directory/kinds.ts";
test("business types match the database list", () => {
  const db = ["vet","farrier","dentist","bodywork","trainer","lessons","trail_rides","sales_auction","boarding_barn","breeder","feed_store",
    "tack_store","trailer_dealer","hauler","venue","club","rescue","trail_park","guest_ranch","therapy_riding","insurance","photographer",
    "farm_ranch","non_horse","other","unsure"];
  assert.deepEqual(BUSINESS_TYPES.map(([k]) => k).sort(), [...db].sort());
  assert.equal(typeLabel("unsure"), null);
  assert.equal(typeLabel("vet"), "Veterinarian");
  assert.ok(!isBusinessType("drop table"));
});
test("every Find a pro kind maps to a directory type and back", () => {
  for (const [k] of SERVICE_KINDS) assert.ok(k in PRO_KIND_TO_TYPE, k);
  for (const [k, t] of Object.entries(PRO_KIND_TO_TYPE)) if (t) assert.ok(isBusinessType(t), `${k} -> ${t}`);
  for (const [t, k] of Object.entries(TYPE_TO_PRO_KIND)) assert.ok(SERVICE_KINDS.some(([s]) => s === k), `${t} -> ${k}`);
  assert.ok(!PRO_TYPES.some(([k]) => k === "unsure" || k === "non_horse"));
});
test("type stays in directory links", () => {
  assert.equal(dHref({ type: "farrier", state: "TX" }), "/businesses?state=TX&type=farrier");
});
test("discipline list matches the classifier", async () => {
  const { DISCIPLINES } = await import("../../lib/directory-core.ts");
  const { readFileSync } = await import("node:fs");
  const py = readFileSync(new URL("../../scripts/directory/classify_types.py", import.meta.url), "utf8");
  const block = py.slice(py.indexOf("DISC = ["), py.indexOf("DISC = [(d"));
  const names = [...block.matchAll(/\(\s*"([^"]+)",\s*r"/g)].map((m) => m[1]);
  assert.deepEqual([...DISCIPLINES].sort(), names.sort());
});
