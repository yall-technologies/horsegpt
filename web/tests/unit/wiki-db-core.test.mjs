// Unit tests for horse wiki facts saved from HorseGPT's own results database (lib/wiki-db-core.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fieldKey, dbTrust, mergeFacts, fromStandings, fromPlacings, fromProgeny, fromSales } from "../../src/features/chat-ai/domain/wiki-db-core.ts";

test("field names are snake_case and at most 60 characters", () => {
  assert.equal(fieldKey("Open 1D  Go-Round 2 place 1"), "open_1d_go_round_2_place_1");
  assert.match(fieldKey("x".repeat(90) + " y"), /^[a-z0-9_]{1,60}$/);
  assert.equal(fieldKey("!!!"), "fact");
});
test("our data is trust 3, or 4 when its page is the association itself", () => {
  assert.equal(dbTrust(null), 3);
  assert.equal(dbTrust("https://results.example.com/x"), 3);
  assert.equal(dbTrust("https://www.prorodeo.com/results/123"), 4);
});
test("ties and duplicates become one fact with both values, never a fake disagreement", () => {
  const base = { kind: "event", subject: "Big Show", field: "open_place_1", as_of: null, url: null, quote: null, trust: 3, cls: "final_result", path: "/x" };
  const m = mergeFacts([{ ...base, value: "Horse A" }, { ...base, value: "Horse B" }, { ...base, value: "horse a" }]);
  assert.equal(m.length, 1);
  assert.equal(m[0].value, "Horse A; Horse B");
});
test("standings: only finished seasons; event ranks plus each name's own line", () => {
  const rows = [{ rank: 1, kind: "rider", src: "prca", ref: "r1", name: "Kassie Mowry", detail: null, money: 312345.4, results: 50 },
    { rank: 2, kind: "horse", src: "barrel", ref: "h1", name: "Dash Horse", detail: null, money: null, results: 3 }];
  const now = new Date("2026-12-16T00:00:00Z");
  assert.deepEqual(fromStandings("prca_br", "PRCA Barrel Racing", 2026, rows, now), []);
  const f = fromStandings("prca_br", "PRCA Barrel Racing", 2025, rows, now);
  const rank1 = f.find((x) => x.field === "rank_01");
  assert.equal(rank1.subject, "2025 PRCA Barrel Racing standings");
  assert.equal(rank1.value, "Kassie Mowry ($312,345)");
  assert.equal(rank1.path, "/standings?board=prca_br&season=2025");
  const own = f.find((x) => x.subject === "Kassie Mowry");
  assert.equal(own.kind, "person");
  assert.equal(own.field, "2025_prca_barrel_racing_standing");
  assert.equal(own.value, "#1, $312,345");
  assert.equal(f.find((x) => x.subject === "Dash Horse").kind, "horse");
});
test("placings: top 3 per class with time and money; source page sets trust", () => {
  const p = (place_n, horse, extra = {}) => ({ class_name: "Open 1D", go_round: null, place: String(place_n), place_n, horse, horse_ref: null,
    rider: "Rider " + horse, rider_ref: null, time_sec: 15.123, score: null, money: 1500, source_url: "https://www.wpra.com/r/1", ...extra });
  const f = fromPlacings("2025 Test Futurity", "barrel", "ev 1", [p(1, "A"), p(2, "B"), p(3, "C"), p(4, "D")]);
  assert.equal(f.length, 3);
  assert.equal(f[0].field, "open_1d_place_1");
  assert.equal(f[0].value, "A / Rider A (15.123 sec, $1,500)");
  assert.equal(f[0].trust, 4);
  assert.equal(f[0].path, "/results/event/barrel/ev%201");
  assert.deepEqual(fromPlacings(undefined, "barrel", "x", [p(1, "A")]), []);
});
test("sire offspring: each foal's sire and dam, plus the top earner", () => {
  const f = fromProgeny("Sample Iron Blaze", [
    { horse: "Foal One", src: "barrel", ref: "f1", discipline: null, dam: "Mare One", results: 4, money: 9000, best_place: 1, last_date: "2025-06-01" },
    { horse: "Foal Two", src: "barrel", ref: "f2", discipline: null, dam: null, results: 2, money: 20000, best_place: 2, last_date: null }]);
  assert.ok(f.some((x) => x.subject === "Foal One" && x.field === "sire" && x.value === "Sample Iron Blaze" && x.cls === "pedigree"));
  assert.ok(f.some((x) => x.subject === "Foal One" && x.field === "dam" && x.value === "Mare One"));
  assert.ok(!f.some((x) => x.subject === "Foal Two" && x.field === "dam"));
  assert.equal(f.find((x) => x.field === "top_earning_offspring_in_results").value, "Foal Two ($20,000)");
});
test("sales: sold only, field by year; payouts by program", () => {
  const sale = (status, price) => ({ horse: "Sale Horse", sire: null, dam: null, sex: null, price, currency: "USD", status,
    sale_name: "Fall Sale", sale_date: "2024-10-05", hip: "12", consignor: "x", buyer: "y", source_label: "co", source_url: "https://sale.test/1" });
  const f = fromSales([sale("sold", "$42,000"), sale("RNR", "$10,000")],
    [{ program: "Big Incentive", year: "2025", event: "Finals", class_name: "Open", place: "1", horse: "Sale Horse", rider: null, sire: null, dam: null, owner: null, time_or_score: null, payout: "$5,000", source_url: null }]);
  const s = f.find((x) => x.field === "sale_price_2024");
  assert.equal(s.value, "$42,000");
  assert.equal(s.quote, "Fall Sale, hip 12");
  assert.ok(!JSON.stringify(f).includes("x\"") && !f.some((x) => /buyer|consignor/.test(x.field)), "buyers never saved");
  assert.equal(f.find((x) => x.field === "payout_big_incentive_2025_open").value, "$5,000");
});
