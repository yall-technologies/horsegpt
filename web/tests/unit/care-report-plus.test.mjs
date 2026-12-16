// Care report sections, vet summary baseline, monthly overview and the expiring share link.
import { test } from "node:test";
import assert from "node:assert/strict";
import { allergyRows, baseline, buildTables, monthlyOverview, monthsAgo, overviewCsv, sectionOf, tableCsv, tablesCsv } from "../../lib/care-report-plus.ts";
import { readSnapshot, signToken, snapshotCsv, snapshotHtml, verifyToken } from "../../lib/care-share.ts";

const row = (area, kind, date, extra = {}) => ({ date, area, kind, title: null, details: {}, provider: null, nextDue: null, expires: null, files: 0, ...extra });

test("rows go to the right section", () => {
  assert.equal(sectionOf(row("Vaccines and deworming", "Vaccine", "2026-01-01")), "vaccines");
  assert.equal(sectionOf(row("Vaccines and deworming", "Fecal egg count", "2026-01-01")), "deworming");
  assert.equal(sectionOf(row("Travel and hauling", "Coggins test", "2026-01-01")), "papers");
  assert.equal(sectionOf(row("Health and vet records", "Vet visit", "2026-01-01")), "health");
  assert.equal(sectionOf(row("Health and vet records", "Measurement", "2026-01-01")), "vitals");
  assert.equal(sectionOf(row("Health and vet records", "Medication dose", "2026-01-01")), "meds");
  assert.equal(sectionOf(row("Farrier and hoof care", "Lost shoe", "2026-01-01")), "farrier");
  assert.equal(sectionOf(row("Training and riding logs", "Training note", "2026-01-01")), null);
});

test("only the chosen sections are built, in report order, and CSV quotes safely", () => {
  const input = { rows: [row("Vaccines and deworming", "Vaccine", "2026-02-01", { title: 'West Nile, "annual"', details: { lot: "A1" } })], readings: [{ id: "1", date: "2026-02-02", temp: 100.1 }], meds: [], feed: [], expenses: [{ date: "2026-02-01", kind: "Vet", vendor: null, cents: 12050, notes: null }] };
  const t = buildTables(input, ["expenses", "vaccines", "vitals"]);
  assert.deepEqual(t.map((x) => x.key), ["vaccines", "vitals", "expenses"]);
  assert.match(tableCsv(t[0]), /"West Nile, ""annual"""/);
  assert.equal(t[2].rows[0][3], "$120.50");
  assert.match(tablesCsv(t), /^Section,Column 1/);
});

test("baseline is the middle reading, needs 3 readings, and ignores old ones", () => {
  const rs = [100.0, 100.4, 101.0, 99.8].map((temp, i) => ({ id: String(i), date: `2026-0${i + 5}-01`, temp }));
  rs.push({ id: "old", date: "2024-01-01", temp: 104, pulse: 30 });
  const b = baseline(rs, "2025-12-16");
  assert.equal(b.length, 1);
  assert.equal(b[0].usual, 100.2);
  assert.equal(b[0].count, 4);
  assert.deepEqual(baseline(rs.slice(0, 2), "2025-12-16"), []);
  assert.equal(monthsAgo("2026-12-16", 12), "2025-12-16");
  assert.equal(allergyRows([row("Health and vet records", "Allergy or reaction", "2026-01-01"), row("Health and vet records", "Vet visit", "2026-01-01")]).length, 1);
});

test("monthly overview lists treatments per horse with cost for the month only", () => {
  const recs = [
    { animalId: "a", date: "2026-11-03", area: "health", kind: "vet_visit", title: "Exam", cost: 120.5 },
    { animalId: "a", date: "2026-11-20", area: "farrier", kind: "trim", title: "Trim", cost: 45 },
    { animalId: "a", date: "2026-10-20", area: "farrier", kind: "trim", title: "Old", cost: 45 },
    { animalId: "b", date: "2026-11-05", area: "training", kind: "note", title: "Ride", cost: null },
  ];
  const o = monthlyOverview(recs, "2026-11", [{ id: "a", name: "Dash" }, { id: "b", name: "Blue" }]);
  assert.equal(o.length, 1);
  assert.equal(o[0].cost, 16550);
  assert.match(overviewCsv("2026-11", o), /2026-11,Dash,2026-11-03,health/);
});

test("share link: signed, expires, and cannot be changed", () => {
  const path = "11111111-1111-1111-1111-111111111111/care-share/2000000000-abc_DEF-1.csv";
  const tok = signToken(path, 2_000_000_000, "secret");
  assert.deepEqual(verifyToken(tok, "secret", 1_900_000_000), { path, exp: 2_000_000_000 });
  assert.equal(verifyToken(tok, "secret", 2_000_000_001), null);
  assert.equal(verifyToken(tok, "other", 1), null);
  const [b, s] = tok.split(".");
  const forged = Buffer.from(JSON.stringify({ p: path.replace("1111", "2222"), e: 2_000_000_000 })).toString("base64url");
  assert.equal(verifyToken(`${forged}.${s}`, "secret", 1), null);
  assert.equal(verifyToken("nonsense", "secret", 1), null);
  assert.equal(signToken("../../etc/passwd", 2_000_000_000, "secret").length > 0, true);
  assert.equal(verifyToken(signToken("../../etc/passwd", 2_000_000_000, "secret"), "secret", 1), null);
  assert.ok(b);
});

test("share snapshot round-trips and the page escapes markup", () => {
  const tables = [{ key: "health", label: "Health and vet visits", columns: ["Date", "What"], rows: [["2026-01-02", "<script>alert(1)</script>"], ["2026-01-03", "Colic, mild"]] }, { key: "vaccines", label: "Vaccines", columns: ["Date", "What"], rows: [] }];
  const csv = snapshotCsv({ title: "Dash: care report", subtitle: "All records", made: "Dec 16, 2026", expires: "Dec 23, 2026", sections: ["health", "vaccines"] }, tables);
  const back = readSnapshot(csv);
  assert.equal(back.meta.title, "Dash: care report");
  assert.deepEqual(back.tables[0].rows[1], ["2026-01-03", "Colic, mild"]);
  assert.deepEqual(back.tables[0].columns, ["Date", "What"]);
  const html = snapshotHtml(back);
  assert.ok(!html.includes("<script>alert"));
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /Nothing on file/);
  assert.match(html, /noindex/);
});
