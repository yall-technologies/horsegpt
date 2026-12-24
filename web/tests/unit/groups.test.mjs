// Unit tests for the groups, Meet and fan game rules (lib/groups-core.ts).
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fantasyPoints, friendlyError, isHttpsUrl, isSlug, kindLabel, lookingForLabel, milesFromMeters, minutesText, monthName,
  parseScore, pickKey, rideLine, scoreVsJudges, slugFromName, statsLine,
} from "../../lib/groups-core.ts";

test("donation links: https only, no scripts, no spaces", () => {
  assert.equal(isHttpsUrl("https://example.org/give"), true);
  assert.equal(isHttpsUrl("  https://sample-rescue.org/donate?x=1 "), true);
  assert.equal(isHttpsUrl("http://example.org"), false);
  assert.equal(isHttpsUrl("javascript:alert(1)"), false);
  assert.equal(isHttpsUrl("https://exa mple.org"), false);
  assert.equal(isHttpsUrl("https://localhost"), false);
  assert.equal(isHttpsUrl(`https://example.org/${"a".repeat(300)}`), false);
  assert.equal(isHttpsUrl(null), false);
});

test("slugs match the database rule", () => {
  assert.equal(slugFromName("Sample Riders Club"), "sample-riders-club");
  assert.equal(slugFromName("  Ünïcode & Co!! "), "n-code-co");
  assert.equal(slugFromName("A"), "a-group");
  assert.equal(slugFromName("!!!"), "group");
  assert.ok(slugFromName("x".repeat(100)).length <= 48);
  assert.equal(isSlug("sample-riders-club"), true);
  assert.equal(isSlug("Bad Slug"), false);
  assert.equal(isSlug("ab"), false);
});

test("fantasy points: 1st is 10 down to 10th is 1; lower places 1; no time or no place 0", () => {
  assert.equal(fantasyPoints(1), 10);
  assert.equal(fantasyPoints(3), 8);
  assert.equal(fantasyPoints(10), 1);
  assert.equal(fantasyPoints(14), 1);
  assert.equal(fantasyPoints(null), 0);
  assert.equal(fantasyPoints(2, "NT"), 0);
  assert.equal(fantasyPoints(0), 0);
});

test("pick keys ignore case and extra spaces, like the database", () => {
  assert.equal(pickKey("Sample  Spin Doctor ", "SAMPLE Rider A"), "sample spin doctor|sample rider a");
  assert.equal(pickKey("Sample Mare", null), "sample mare|");
});

test("fan scores: 0 to 1000 with up to 2 decimals; comparison with the judges", () => {
  assert.equal(parseScore("72.5"), 72.5);
  assert.equal(parseScore("72,25"), 72.25);
  assert.equal(parseScore(" 70 "), 70);
  assert.equal(parseScore("-1"), null);
  assert.equal(parseScore("1001"), null);
  assert.equal(parseScore("7.123"), null);
  assert.equal(parseScore("abc"), null);
  assert.equal(scoreVsJudges(73, 74.5), "1.5 below the judges");
  assert.equal(scoreVsJudges(75, 74.5), "0.5 above the judges");
  assert.equal(scoreVsJudges(74.5, 74.5), "Same as the judges");
  assert.equal(scoreVsJudges(null, 70), null);
});

test("ride cards and month stats read in plain words", () => {
  assert.equal(milesFromMeters(8046.72), 5);
  assert.equal(milesFromMeters(null), null);
  assert.equal(minutesText(45), "45 min");
  assert.equal(minutesText(75), "1 hr 15 min");
  assert.equal(minutesText(120), "2 hr");
  assert.equal(minutesText(0), "0 min");
  assert.equal(rideLine({ kind: "ride", ride_kind: "trail", horse_name: "Sample Bay", minutes: 45, distance_m: 8046.72 }), "Trail ride · Sample Bay · 45 min · 5 mi");
  assert.equal(rideLine({ kind: "ride" }), "Ride");
  assert.equal(statsLine({ kind: "ride_stats", rides: 1, minutes: 30 }), "1 ride · 30 min");
  assert.equal(statsLine({ kind: "ride_stats", rides: 12, minutes: 600, distance_m: 40000 }), "12 rides · 10 hr · 24.9 mi");
  assert.equal(monthName("2026-12-01"), "December 2026");
  assert.equal(monthName(null), "This month");
});

test("labels and database errors in plain words", () => {
  assert.equal(kindLabel("ownership"), "Horse owners group");
  assert.equal(kindLabel("nope"), "Group");
  assert.equal(lookingForLabel(["riding_buddy", "dating"]), "Riding buddies, Dating");
  assert.equal(lookingForLabel(null), "");
  assert.match(friendlyError("HG_ADULTS_ONLY: meeting people is for members 18 or older"), /18 or older/);
  assert.match(friendlyError("HG_PICKS_FULL: x"), /up to 5/);
  assert.match(friendlyError("HG_DM_NOT_ALLOWED: youth_rule"), /private chat.*parent linked/);
  assert.equal(friendlyError("boom"), "That didn't work. Check your signal and try again.");
  assert.equal(friendlyError(undefined, "Not sent."), "Not sent.");
});
