// Unit tests for the timing-file reader (lib/timing-import.ts) on sample files we made (tests/fixtures/timing).
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fieldFor, parseTiming, placeRows, readTime, secondsText } from "../../src/features/results-standings/domain/timing-parse.ts";
import { matchRow } from "../../src/features/results-standings/domain/timing-match.ts";

const fx = (n) => readFileSync(new URL(`../fixtures/timing/${n}`, import.meta.url), "utf8");

test("times: plain, decimal comma, minutes, codes, junk", () => {
  assert.deepEqual(readTime("15.234"), { seconds: 15.234, code: null, ok: true });
  assert.equal(readTime("17,512").seconds, 17.512);
  assert.equal(readTime("1:02.345").seconds, 62.345);
  assert.equal(readTime("NO TIME").code, "NT");
  assert.equal(readTime("scr").code, "SCR");
  assert.equal(readTime("15.1x2").ok, false);
  assert.equal(readTime("0").ok, false);
  assert.equal(secondsText(14.9), "14.9");
  assert.equal(secondsText(15.234), "15.234");
});

test("headers are recognised by plain words", () => {
  assert.equal(fieldFor("Back #"), "back");
  assert.equal(fieldFor("Draw"), "order");
  assert.equal(fieldFor("Pen"), "penalties");
  assert.equal(fieldFor("Total Time"), "time");
  assert.equal(fieldFor("Rider Name"), "rider");
  assert.equal(fieldFor("Sponsor"), null);
});

test("CSV with a header: quoted names, penalties added, NT unplaced, bad time flagged, ties share a place", () => {
  const p = parseTiming(fx("barrels-header.csv"));
  assert.equal(p.format, "csv");
  assert.equal(p.rows.length, 5);
  const [a, b, c, d, e] = p.rows;
  assert.equal(b.rider, "Rider, Sample Two");
  assert.equal(b.total, 19.901);
  assert.equal(c.code, "NT");
  assert.equal(c.place, null);
  assert.deepEqual(e.issues, ['Time "15.1x2" can\'t be read.']);
  assert.equal(e.place, null);
  // D 14.901 first, A 15.234 second, B 19.901 third
  assert.equal(d.place, 1);
  assert.equal(a.place, 2);
  assert.equal(b.place, 3);
  assert.equal(a.back, "112");
  assert.equal(a.order, 1);
});

test("semicolon file with decimal commas and CRLF line ends", () => {
  const p = parseTiming(fx("poles-semicolon.csv"));
  assert.equal(p.format, "semicolon");
  assert.equal(p.rows.length, 3);
  assert.equal(p.rows[0].timeSeconds, 17.512);
  assert.equal(p.rows[1].penalties, 2.5);
  assert.equal(p.rows[1].total, 19.38);
  assert.equal(p.rows[2].code, "DQ");
  assert.equal(p.rows[0].place, 1);
});

test("tab file without a header reads the usual column order and says so", () => {
  const p = parseTiming(fx("goat-noheader.tsv"));
  assert.equal(p.format, "tsv");
  assert.equal(p.rows.length, 3);
  assert.equal(p.rows[0].timeSeconds, 62.345);
  assert.equal(p.rows[1].rider, "Sample Rider Ten");
  assert.equal(p.rows[1].place, 1);
  assert.equal(p.rows[2].code, "SCR");
  assert.ok(p.warnings.some((w) => w.includes("No header row")));
});

test("fixed-width timer printout: title skipped, right-aligned numbers, names with spaces, NO TIME", () => {
  const p = parseTiming(fx("timer-printout.txt"));
  assert.equal(p.format, "fixed");
  assert.equal(p.rows.length, 4, JSON.stringify(p.rows.map((r) => r.raw)));
  const [a, b, c, d] = p.rows;
  assert.equal(a.rider, "Sample Rider One");
  assert.equal(a.horse, "SAMPLE HORSE A");
  assert.equal(b.back, "41");
  assert.equal(b.horse, "SAMPLE HORSE BB");
  assert.equal(b.total, 19.9);
  assert.equal(c.order, 10);
  assert.equal(c.code, "NT");
  assert.equal(d.place, 1);
  assert.equal(a.place, 2);
  assert.ok(p.warnings.some((w) => w.includes("title")));
});

test("empty and junk files never throw", () => {
  assert.deepEqual(parseTiming("").rows, []);
  const p = parseTiming("hello there\nnothing to see");
  assert.ok(p.rows.every((r) => r.issues.length > 0));
});

test("placeRows keeps places the file already had", () => {
  const p = parseTiming("Place,Rider,Horse,Time\n2,Sample A,H A,15.5\n1,Sample B,H B,15.9\n");
  assert.equal(p.rows[0].place, 2);
  assert.equal(placeRows(p.rows).find((r) => r.rider === "Sample A").place, 1);
});

test("matching: back number first, then rider and horse names; mismatches are noted", () => {
  const entries = [
    { id: "e1", back: "112", rider: "Sample Rider One", horse: "SAMPLE HORSE A", animalId: "a1", riderProfileId: null },
    { id: "e2", back: "118", rider: "Sample Rider Two", horse: "SAMPLE HORSE B", animalId: null, riderProfileId: "p2" },
    { id: "e3", back: null, rider: "Sample Rider Three", horse: "Sample Horse C", animalId: "a3", riderProfileId: null },
  ];
  assert.deepEqual(matchRow({ back: "112", rider: "Sample Rider One", horse: "SAMPLE HORSE A" }, entries),
    { entryId: "e1", animalId: "a1", riderProfileId: null, how: "back", note: null });
  assert.match(matchRow({ back: "118", rider: "Someone Else", horse: "SAMPLE HORSE B" }, entries).note, /entered as/);
  assert.equal(matchRow({ back: null, rider: "sample rider three", horse: "SAMPLE HORSE C" }, entries).entryId, "e3");
  assert.equal(matchRow({ back: "999", rider: "Nobody", horse: "None" }, entries).how, "none");
});
