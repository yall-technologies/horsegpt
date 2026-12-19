// Unit tests for the smart-upload parser and matcher, on the worked example (extracted.json shape).
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  applyDecisions, buildProposal, checkEarnings, earningsByYear, maskPrivate, matchHorse, parseFileRead, normName, personName, isoDate,
} from "../../src/features/uploads-documents/domain/extract-core.ts";
import { exampleContext, exampleExtractions } from "../../src/features/uploads-documents/domain/extract-example.ts";

const ex = JSON.parse(readFileSync(new URL("../fixtures/extracted-example.json", import.meta.url), "utf8"));
const extractions = exampleExtractions(ex);
const ctx = exampleContext(ex);
const [paper, report] = extractions;

test("each file read fits the model schema", () => {
  for (const e of extractions) assert.ok(parseFileRead(e.read), `${e.file.name} should parse`);
  assert.equal(parseFileRead({ document_kind: "nope" }), null);
});

test("the paper is for SAMPLE NOBLE GROVE and the PDF is for his dam", () => {
  assert.equal(paper.read.horse.name.value, "SAMPLE NOBLE GROVE");
  assert.equal(paper.read.horse.reg_no.value, "6013271");
  assert.equal(report.read.horse.name.value, "MORNING MESA");
  assert.equal(paper.read.ancestors.find((a) => a.path === "D").name, "MORNING MESA");
  const p = buildProposal(extractions, ctx);
  assert.match(p.intro, /registration paper for SAMPLE NOBLE GROVE/);
  assert.match(p.intro, /MORNING MESA\*\*, his dam/);
});

test("48 placings add up to the printed $77,407.40, to the cent", () => {
  const c = checkEarnings(report.read);
  assert.equal(c.rows, 48);
  assert.equal(c.sum, 77407.4);
  assert.equal(c.matches, true);
  const years = earningsByYear(report.read.placings);
  assert.deepEqual(years.map((y) => [y.year, y.placings, y.earnings]), [
    ["2015", 2, 13027], ["2016", 31, 58500.39], ["2017", 8, 2199.33], ["2018", 2, 1979.42], ["2019", 5, 1701.26],
  ]);
  assert.deepEqual(years.find((y) => y.year === "2017").riders, ["Wade N Toller", "Sam Alder"]);
});

test("a wrong total is shown, not hidden", () => {
  const bad = { ...report.read, earnings_total: 70000 };
  assert.equal(checkEarnings(bad).matches, false);
  const p = buildProposal([paper, { ...report, read: bad }], ctx);
  assert.match(p.steps.find((s) => s.id === "results").text, /doesn't match the rows/);
});

test("matcher: 3 registry rows for MORNING MESA become one horse", () => {
  const m = matchHorse({ name: "MORNING MESA", reg_no: "5456182", year: "2012" }, ctx);
  assert.equal(m.status, "linked");
  assert.equal(m.duplicates, 2);
  assert.deepEqual(m.ids, ["30905", "45319", "124208"]);
});

test("matcher: new horse, IBR placeholder years, spelling conflict", () => {
  assert.equal(matchHorse({ name: "SAMPLE NOBLE GROVE", reg_no: "6013271", year: "2019" }, ctx).status, "new");
  const leo = matchHorse({ name: "CEDAR LEO 01IBR", reg_no: "I0000151", year: "1901" }, ctx);
  assert.equal(leo.status, "linked");
  assert.equal(leo.conflict, undefined);
  const spark = matchHorse({ name: "RUNING FLARE", reg_no: "2919185", year: "1990" }, ctx);
  assert.equal(spark.status, "linked");
  assert.match(spark.conflict, /spelling: paper RUNING FLARE, registry RUNNING FLARE/);
  assert.equal(matchHorse({ name: "SAMPLE EMBER CREEK", reg_no: "3775591", year: "1991" }, ctx).status, "new");
});

test("matcher: a horse with the same year and number in the member's records links to it", () => {
  const m = matchHorse({ name: "Pepper", reg_no: "X1", year: "2018" }, { ...ctx, records: [{ id: "r1", kind: "horse", name: "PEPPER", reg_no: "X1" }] });
  assert.equal(m.recordId, "r1");
  assert.equal(m.status, "linked");
});

test("review: five checks in order, plus the possible SUMMIT result, nothing decided", () => {
  const p = buildProposal(extractions, ctx);
  assert.deepEqual(p.steps.map((s) => s.kind), ["confirm-horse", "link-dam", "sire", "people", "results", "possible"]);
  const sire = p.steps.find((s) => s.id === "sire");
  assert.match(sire.text, /3 other horses' pedigrees \(ROAMER FLIT, HOT SHOT CEDAR and HE CHASES THE WIND\)/);
  assert.match(sire.text, /link all 4 foals/);
  const dam = p.steps.find((s) => s.id === "dam");
  assert.match(dam.note, /listed 3 times/);
  const people = p.steps.find((s) => s.id === "people");
  assert.match(people.text, /OWEN MARLOW\*\* is the breeder and current owner on the paper, already in our records, and the Equistat PDF lists him as MORNING MESA's owner in 2018 to 2019\. One person, 3 places/);
  const res = p.steps.find((s) => s.id === "results");
  assert.equal(res.stats[0].n, "45");
  assert.equal(res.stats[1].n, "3");
  assert.equal(res.rows.filter((r) => r.dup).length, 3);
  const maybe = p.steps.find((s) => s.kind === "possible");
  assert.match(maybe.text, /31st at The SUMMIT 2026 in Fort Worth, ridden by Toby Harlan/);
  assert.equal(maybe.confidence, 0.7);
});

test("review: conflicts are listed for the member", () => {
  const p = buildProposal(extractions, ctx);
  assert.ok(p.conflicts.some((c) => /RUNING FLARE spelling/.test(c)));
  assert.ok(p.conflicts.some((c) => /CEDAR LEO, EL HATTIE BELL and TWO HATTIE BELL/.test(c)));
  assert.ok(p.conflicts.some((c) => /SAMPLE EMBER CREEK foal year: paper 1991, registry 1990/.test(c)));
  assert.match(p.steps.find((s) => s.id === "sire").note, /foaled in 1991\. Pedigree records say 1990/);
  assert.match(p.draft.conflictsNote, /The paper wins here/);
});

test("what this adds: creates, links and duplicates avoided", () => {
  const p = buildProposal(extractions, ctx);
  const strong = (xs) => xs.map((x) => x.strong);
  assert.ok(strong(p.adds.creates).includes("SAMPLE NOBLE GROVE"));
  assert.ok(strong(p.adds.creates).includes("SAMPLE EMBER CREEK"));
  assert.ok(strong(p.adds.creates).includes("3 ancestors"));
  assert.ok(strong(p.adds.creates).includes("Sam Alder and Wade N Toller"));
  assert.ok(strong(p.adds.creates).includes("28 shows, 45 results"));
  assert.ok(strong(p.adds.links).includes("MORNING MESA"));
  assert.ok(strong(p.adds.links).includes("QX DASH TO CLOUDS, SIX QUIET GEMS"));
  assert.equal(p.counts.creates, 7);
  assert.ok(strong(p.adds.duplicates).includes("MORNING MESA listed 3 times"));
  assert.ok(strong(p.adds.duplicates).includes("ROAMER FLIT and NOWORRIESNOHURRY"));
  assert.equal(p.draft.laterResults.length, 8);
  assert.match(p.draft.question.text, /June Marlow 8th at Heber City, UT on Aug 2, 2019 for \$714\.23/);
});

test("nothing is saved on No; skipped steps are left out", () => {
  const p = buildProposal(extractions, ctx);
  assert.equal(applyDecisions(p, { horse: "no" }, extractions).plan.saveHorse, false);
  const all = applyDecisions(p, { horse: "yes", dam: "link", sire: "create", people: "link", results: "add", [p.steps.at(-1).id]: "yes" }, extractions);
  assert.equal(all.plan.saveHorse, true);
  assert.equal(all.plan.results.length, 45);
  assert.equal(all.plan.confirmed.length, 1);
  assert.equal(all.record.results[0].event, "The SUMMIT 2026");
  const some = applyDecisions(p, { horse: "yes", sire: "skip", results: "skip" }, extractions);
  assert.equal(some.record.earnings, null);
  assert.equal(some.plan.results.length, 0);
  assert.equal(some.record.pedigree.find((n) => n.path === "S").status, "skipped");
  assert.equal(some.record.pedigree.find((n) => n.path === "D").status, "skipped");
});

test("privacy: street addresses, phones, emails and card numbers are masked", () => {
  const s = maskPrivate("OWEN MARLOW 1234 N Cedar Ridge Rd, Box 55, call (435) 555-0182 or clay@example.com, card 4111 1111 1111 1111. AQHA 6013271");
  assert.doesNotMatch(s, /1234|Cedar|555|example\.com|4111/);
  assert.match(s, /OWEN MARLOW/);
  assert.match(s, /6013271/);
  const read = parseFileRead({ ...paper.read, people: [{ ...paper.read.people[0], name: "OWEN MARLOW 1234 Main St" }] });
  assert.equal(read.people[0].name, "OWEN MARLOW [address hidden]");
});

test("names and dates", () => {
  assert.equal(normName("CEDAR LEO 01IBR"), "CEDAR LEO");
  assert.equal(personName("ALDER, SAM"), "Sam Alder");
  assert.equal(isoDate("12/07/15"), "2015-12-07");
  assert.equal(isoDate("2019-04-07"), "2019-04-07");
});

// Kinnon's chat check (Vercel comment ZqLgGE2FUtiV): a JPG, an iPhone HEIC and a PDF sent together must all be counted,
// and a file the reader couldn't open is named, not dropped ("I saved 1 file" for 3 files was the bug).
test("every file sent is counted and unread ones are named", () => {
  const blank = { value: null, confidence: null, region: "", quote: "" };
  const read = (readable) => ({ document_kind: "other", document_title: "x", report_date: null, readable, retake_tip: readable ? null : "kept",
    horse: { name: blank, reg_no: blank, breed: blank, color: blank, sex: blank, foal_date: blank, foaled_in: blank, conception: blank },
    ancestors: [], people: [], earnings_by_year: [], earnings_total: null, placings: [] });
  const files = [["test-photo.jpg", "photo", true], ["test-photo.heic", "photo", false], ["test-equistat.pdf", "pdf", true]];
  const exs = files.map(([name, kind, ok]) => ({ file: { name, kind, size: 1 }, read: read(ok) }));
  const p = buildProposal(exs, { hits: {}, foals: {}, ancestorYears: {}, registryDown: false, records: [], results: [] });
  assert.match(p.intro, /I saved all 3 files/);
  assert.match(p.intro, /couldn't read test-photo\.heic/);
  assert.equal(p.files.length, 3);
  assert.ok(p.steps.some((s) => s.kind === "retake" && /test-photo\.heic/.test(s.title)));
});

// An empty PDF (no words, tiny file) is called empty, not "couldn't read" (Handoffs row 126 leftover).
test("an empty PDF is called empty, not unreadable", () => {
  const blank = { value: null, confidence: null, region: "", quote: "" };
  const read = (title, readable) => ({ document_kind: "other", document_title: title, report_date: null, readable, retake_tip: readable ? null : "tip",
    horse: { name: blank, reg_no: blank, breed: blank, color: blank, sex: blank, foal_date: blank, foaled_in: blank, conception: blank },
    ancestors: [], people: [], earnings_by_year: [], earnings_total: null, placings: [] });
  const exs = [{ file: { name: "blank.pdf", kind: "pdf", size: 1 }, read: read("Empty PDF", false) }];
  const p = buildProposal(exs, { hits: {}, foals: {}, ancestorYears: {}, registryDown: false, records: [], results: [] });
  assert.match(p.intro, /blank\.pdf looks empty/);
  assert.doesNotMatch(p.intro, /couldn't read/);
  assert.ok(p.steps.some((s) => s.kind === "retake" && s.title === "blank.pdf looks empty"));
});

// Long Equi-Stat PDFs (Dec 16 walkthrough 1.3): read in pieces, then joined into one read.
import { mergeReads, textChunks } from "../../src/features/uploads-documents/domain/extract-core.ts";
test("textChunks cuts long text at line breaks and keeps every character's line", () => {
  const lines = Array.from({ length: 3000 }, (_, i) => `12/0${i % 9}/15 Show ${i} BROP4D ${i % 5} $${i}`);
  const parts = textChunks(lines.join("\n"), 24_000);
  assert.ok(parts.length > 1);
  assert.ok(parts.every((p) => p.length <= 24_000));
  assert.equal(parts.join("\n").split("\n").length, 3000);
});
test("mergeReads fills horse facts from any piece and keeps all placing rows in order", () => {
  const base = parseFileRead(ex.files?.[0]?.read ?? extractions[0].read) ?? extractions[0].read;
  const a = { ...base, horse: { ...base.horse, reg_no: { value: null, confidence: null, region: "", quote: "" } }, placings: base.placings.slice(0, 2), earnings_total: null };
  const b = { ...base, placings: base.placings.slice(2), earnings_total: 1234.5 };
  const m = mergeReads([a, b]);
  assert.equal(m.horse.reg_no.value, base.horse.reg_no.value);
  assert.equal(m.placings.length, base.placings.length);
  assert.deepEqual(m.placings, base.placings);
  assert.equal(m.earnings_total, 1234.5);
});

test("near-miss model reply (missing lists, 95 confidence, odd kind, one bad row) is repaired, not thrown away", () => {
  const raw = {
    document_kind: "whiteboard", document_title: "Pasture list", readable: true,
    horse: { name: { value: "BEAR", confidence: 95, region: "top", quote: "BEAR" }, breed: "Quarter Horse" },
    placings: [{ date: "1/2/26", show: "Test", place: "2", tie: false, money: "$100" }, { nonsense: true }],
  };
  const r = parseFileRead(raw);
  assert.ok(r);
  assert.equal(r.document_kind, "other");
  assert.equal(r.horse.name.value, "BEAR");
  assert.equal(r.horse.name.confidence, 0.95);
  assert.equal(r.horse.breed.value, "Quarter Horse");
  assert.equal(r.horse.reg_no.value, null);
  assert.deepEqual(r.ancestors, []);
  assert.equal(r.placings.length, 1);
  assert.equal(r.placings[0].money, 100);
});

test("a year-only foal date shows the year, not a made-up January 1", async () => {
  const { foaledText } = await import("../../src/features/uploads-documents/domain/extract-core.ts");
  assert.equal(foaledText("2019", "2019-01-01"), "2019");
  assert.equal(foaledText("April 07, 2019", "2019-04-07"), "April 7, 2019");
});
