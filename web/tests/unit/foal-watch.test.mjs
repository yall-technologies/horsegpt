// Unit tests for foal watch: readiness from logged signs, night-check timing, camera link, watch groups.
//   node --test tests/unit/foal-watch.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { countdown } from "../../lib/breeding/dates.ts";
import {
  FOAL_WATCH_SOURCES, LEVEL_WORDS, THRESHOLDS, VET_LINE, cleanCameraUrl, cleanSigns, nextCheckAt, readiness, signWords, typedNumber,
  watchFromRecords, watchGroup,
} from "../../lib/breeding/foal-watch.ts";

const NOW = "2027-03-01T03:00:00Z";
const at = (hoursAgo) => new Date(Date.parse(NOW) - hoursAgo * 3_600_000).toISOString();
const log = (hoursAgo, signs) => ({ at: at(hoursAgo), signs: cleanSigns(signs) });

test("no signs: not close yet", () => {
  const r = readiness([], NOW);
  assert.equal(r.level, "far");
  assert.equal(r.words, "Not close yet");
  assert.equal(r.lastAt, null);
});

test("calcium over 200 ppm or pH 6.4 or lower: likely within 24-72 hours", () => {
  assert.equal(readiness([log(1, { calcium_ppm: 300 })], NOW).level, "likely");
  assert.equal(readiness([log(1, { calcium_ppm: 201 })], NOW).level, "likely");
  assert.equal(readiness([log(1, { ph: 6.4 })], NOW).level, "likely");
  assert.equal(readiness([log(1, { ph: 6.2 })], NOW).words, "Likely within 24-72 hours: check often, stay close");
  assert.notEqual(readiness([log(1, { calcium_ppm: 200 })], NOW).level, "likely");
  assert.notEqual(readiness([log(1, { ph: 6.8 })], NOW).level, "likely");
});

test("calcium past 100 ppm, waxing, full udder and milk are only 'getting close'", () => {
  assert.equal(readiness([log(2, { calcium_ppm: 150 })], NOW).level, "close");
  assert.equal(readiness([log(2, { waxed: true })], NOW).level, "close");
  assert.equal(readiness([log(2, { udder: "tight_shiny" })], NOW).level, "close");
  assert.equal(readiness([log(2, { milk: "streaming" })], NOW).level, "close");
  assert.equal(readiness([log(2, { udder: "filling" })], NOW).level, "far");
  assert.equal(readiness([log(2, { calcium_ppm: 80 })], NOW).level, "far");
});

test("the newest reading wins, and old signs stop counting after 72 hours", () => {
  assert.equal(readiness([log(10, { calcium_ppm: 300 }), log(1, { calcium_ppm: 120 })], NOW).level, "close");
  assert.equal(readiness([log(80, { calcium_ppm: 300 })], NOW).level, "far");
  assert.equal(readiness([log(80, { calcium_ppm: 300 })], NOW).lastAt, at(80));
});

test("reasons name the signs and the sources they come from", () => {
  const r = readiness([log(1, { calcium_ppm: 300, waxed: true })], NOW);
  assert.ok(r.reasons.some((x) => /calcium 300/i.test(x)));
  assert.ok(r.sourceIds.every((id) => FOAL_WATCH_SOURCES.some((s) => s.id === id)));
  assert.ok(r.sourceIds.includes("purdue"));
});

test("numbers and sources are the published ones", () => {
  assert.equal(THRESHOLDS.calciumReady, 200);
  assert.equal(THRESHOLDS.phReady, 6.4);
  assert.equal(THRESHOLDS.calciumStart, 100);
  for (const s of FOAL_WATCH_SOURCES) assert.match(s.href, /^https:\/\//);
  assert.match(VET_LINE, /^Call your vet if/);
  assert.match(VET_LINE, /red bag/);
  assert.equal(LEVEL_WORDS.close, "Getting close: check every few hours");
});

test("cleanSigns drops values that make no sense", () => {
  const s = cleanSigns({ calcium_ppm: 99999, ph: 2, temp_f: 101.5, udder: "huge", waxed: true });
  assert.equal(s.calcium_ppm, null);
  assert.equal(s.ph, null);
  assert.equal(s.temp_f, 101.5);
  assert.equal(s.udder, null);
  assert.equal(s.waxed, true);
});

test("typedNumber: blank is null, junk is NaN", () => {
  assert.equal(typedNumber("", 0, 10), null);
  assert.equal(typedNumber("300", 0, 2000), 300);
  assert.equal(typedNumber("6.4", 5, 8.5), 6.4);
  assert.ok(Number.isNaN(typedNumber("abc", 0, 10)));
  assert.ok(Number.isNaN(typedNumber("5000", 0, 2000)));
});

test("signWords reads like a sentence", () => {
  assert.equal(signWords(cleanSigns({ udder: "full", waxed: true, calcium_ppm: 300 })), "Udder full, teats waxed, calcium 300 ppm");
  assert.equal(signWords(cleanSigns({})), "Nothing new");
});

test("next check is the last look plus the interval; past means now", () => {
  const n = nextCheckAt(at(1), 2, NOW);
  assert.equal(n.now, false);
  assert.equal(n.at.toISOString(), new Date(Date.parse(NOW) + 3_600_000).toISOString());
  assert.equal(nextCheckAt(at(5), 2, NOW).now, true);
  assert.equal(nextCheckAt(null, 2, NOW).now, true);
});

test("camera link: only web links", () => {
  assert.equal(cleanCameraUrl(""), null);
  assert.equal(cleanCameraUrl("https://cam.example.com/barn"), "https://cam.example.com/barn");
  assert.equal(cleanCameraUrl("cam.example.com/barn"), "https://cam.example.com/barn");
  assert.equal(cleanCameraUrl("javascript:alert(1)"), undefined);
});

test("watch groups: foal watch and overdue are on watch; due within 30 days is coming up", () => {
  const bred = "2026-04-01";
  assert.equal(watchGroup(countdown(bred, "2027-02-25")), "watch"); // day 330
  assert.equal(watchGroup(countdown(bred, "2027-03-20")), "watch"); // past due
  assert.equal(watchGroup(countdown(bred, "2027-02-14")), "soon");  // day 319: late, due in 21 days
  assert.equal(watchGroup(countdown(bred, "2027-01-20")), null);    // due in 55 days
  assert.equal(watchGroup(null), null);
});

test("settings and signs come out of care records; the newest settings win", () => {
  const recs = [
    { kind: "foal_watch_sign", created_at: at(5), details: { setup: true, check_every_hours: 3, camera_url: "https://a.example.com" } },
    { kind: "foal_watch_sign", created_at: at(2), details: { setup: true, check_every_hours: 1 } },
    { kind: "foal_watch_sign", created_at: at(1), details: { waxed: true } },
    { kind: "foaling", created_at: at(1), details: {} },
  ];
  const w = watchFromRecords(recs);
  assert.equal(w.logs.length, 1);
  assert.equal(w.everyHours, 1);
  assert.equal(w.cameraUrl, "https://a.example.com");
});
