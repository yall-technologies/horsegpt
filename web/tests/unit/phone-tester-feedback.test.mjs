// Unit tests for cell-number normalisation (phone sign-in), the private-test gate and tester feedback.
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizePhone, formatPhone, isE164, lastFour, samePhone, cleanCode, US, countryOfNumber } from "../../src/features/accounts-signin/domain/phone.ts";
import { gateConfig, isTester, testerGate } from "../../src/features/accounts-signin/domain/tester-gate.ts";
import { appVersion, describeDevice, feedbackBody, feedbackSubject, FEEDBACK_PREFIX, isFeedbackSubject, okShotPath } from "../../src/features/admin-support/domain/feedback-core.ts";

// Same rows the change file seeds into horsegpt.phone_countries (test data, not the app's source).
const LIST = [US, ["CA", "Canada", "1", 10, 10], ["MX", "Mexico", "52", 10, 10], ["AU", "Australia", "61", 9, 9],
  ["BR", "Brazil", "55", 10, 11], ["DE", "Germany", "49", 10, 11], ["FR", "France", "33", 9, 9], ["IE", "Ireland", "353", 9, 9],
  ["NZ", "New Zealand", "64", 8, 10], ["GB", "United Kingdom", "44", 10, 10]].map((c) => Array.isArray(c) ? { code: c[0], name: c[1], dial: c[2], national: [c[3], c[4]] } : c);
const ok = (input, country = "US") => { const r = normalizePhone(input, country, LIST); assert.equal(r.ok, true, `${input}: ${r.error}`); return r.e164; };
const no = (input, country = "US", list = LIST) => { const r = normalizePhone(input, country, list); assert.equal(r.ok, false, `${input} should fail`); return r.error; };

test("US numbers in every common shape become +1 and 10 digits", () => {
  for (const v of ["5125550123", "512-555-0123", "(512) 555-0123", "512.555.0123", " 512 555 0123 ", "1 512 555 0123", "+1 512 555 0123", "+15125550123", "001 512 555 0123"]) {
    assert.equal(ok(v), "+15125550123", v);
  }
});

test("US is the default country and Canada shares +1", () => {
  assert.equal(US.code, "US");
  assert.equal(ok("4165550199", "CA"), "+14165550199");
});

test("bad US numbers are refused with a plain reason", () => {
  assert.match(no(""), /Type your cell number/);
  assert.match(no("555 0123"), /10 digits/);
  assert.match(no("0125550123"), /area code/);
  assert.match(no("5121550123"), /area code/); // exchange can't start with 1
  assert.match(no("512 555 01234 5"), /10 digits/);
  assert.match(no("512-CALL-NOW"), /only numbers/);
  assert.match(no("512 555 0123 ext 4"), /extension/);
  assert.match(no("+1 012 555 0123"), /area code/);
  assert.match(no("51+25550123"), /only numbers/);
});

test("other countries: trunk 0 dropped, length checked, + numbers kept", () => {
  assert.equal(ok("07700 900123", "GB"), "+447700900123");
  assert.equal(ok("+44 7700 900123", "US"), "+447700900123");
  assert.equal(ok("0412 345 678", "AU"), "+61412345678");
  assert.equal(ok("55 1234 5678", "MX"), "+525512345678");
  assert.equal(ok("44 7700 900123", "GB"), "+447700900123"); // typed with the country code but no +
  assert.match(no("0770 090", "GB"), /United Kingdom/);
  assert.match(no("+12"), /too few or too many/);
  assert.match(no("+1234567890123456"), /too few or too many/);
});

test("E.164 helpers", () => {
  assert.ok(isE164("+15125550123"));
  assert.ok(!isE164("15125550123"));
  assert.ok(!isE164("+0123456789"));
  assert.equal(formatPhone("+15125550123"), "+1 (512) 555-0123");
  assert.equal(formatPhone("+447700900123", LIST), "+44 7700 900 123");
  assert.equal(lastFour("+15125550123"), "0123");
  assert.ok(samePhone("+15125550123", "15125550123")); // Supabase keeps phone without "+"
  assert.ok(!samePhone("+15125550123", null));
  assert.equal(cleanCode(" 12-34 56 78"), "123456");
});

test("tester gate is off unless TESTER_MODE=1", () => {
  const cfg = gateConfig({ TESTER_EMAILS: "a@example.test" });
  assert.equal(testerGate(cfg, { email: "x@example.test" }, "/chat"), "allow");
});

test("tester gate: listed emails and phones pass, others see the invite-only page", () => {
  const cfg = gateConfig({ TESTER_MODE: "1", TESTER_EMAILS: " Pat@Example.test, sam@example.test ", TESTER_PHONES: "+1 512 555 0123" });
  assert.equal(testerGate(cfg, { email: "pat@example.test" }, "/chat"), "allow");
  assert.equal(testerGate(cfg, { email: "", phone: "15125550123" }, "/horses"), "allow");
  assert.equal(testerGate(cfg, { email: "x@example.test" }, "/chat"), "page");
  assert.equal(testerGate(cfg, { email: "x@example.test" }, "/"), "page");
  assert.equal(testerGate(cfg, { email: "x@example.test" }, "/api/chat"), "api");
  assert.ok(isTester(cfg, { email: "SAM@example.test" }));
  assert.ok(!isTester(cfg, null));
});

test("tester gate leaves signed-out visitors and the open pages alone", () => {
  const cfg = gateConfig({ TESTER_MODE: "1", TESTER_EMAILS: "pat@example.test" });
  assert.equal(testerGate(cfg, null, "/chat"), "allow"); // the sign-in redirect handles them
  for (const p of ["/invite-only", "/sign-in", "/legal/terms", "/help", "/api/stripe/webhook"]) {
    assert.equal(testerGate(cfg, { email: "x@example.test" }, p), "allow", p);
  }
});

test("tester gate fails closed with an empty list", () => {
  const cfg = gateConfig({ TESTER_MODE: "1" });
  assert.equal(testerGate(cfg, { email: "pat@example.test", phone: "" }, "/chat"), "page");
  assert.equal(testerGate(gateConfig({ TESTER_MODE: "1", TESTER_PHONES: "123" }), { phone: "123" }, "/chat"), "page"); // too short to count
});

test("feedback subject, body and version", () => {
  const s = feedbackSubject("The horse page froze\nwhen I tapped Save");
  assert.equal(s, `${FEEDBACK_PREFIX} The horse page froze`);
  assert.ok(isFeedbackSubject(s));
  assert.ok(feedbackSubject("x".repeat(400)).length <= 160);
  const b = feedbackBody({ text: "It froze", page: "/horses", device: "iPhone · Safari 18 · 390×844", version: "abc1234 (preview)", screenshot: "u/feedback-1.png" });
  assert.match(b, /Page: \/horses/);
  assert.match(b, /App version: abc1234 \(preview\)/);
  assert.match(b, /Screenshot: support\/u\/feedback-1.png/);
  assert.equal(appVersion({ VERCEL_GIT_COMMIT_SHA: "abc1234def", VERCEL_ENV: "preview" }), "abc1234 (preview)");
  assert.equal(appVersion({}), "local");
});

test("device line is short and names phone and browser", () => {
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
  assert.equal(describeDevice(iphone, 390, 844), "iPhone · Safari 18 · 390×844");
  const pixel = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
  assert.equal(describeDevice(pixel), "Android 14 · Chrome 131");
  assert.equal(describeDevice(""), "Unknown device · Unknown browser");
});

test("screenshot path must be the member's own feedback file", () => {
  const uid = "00000000-0000-4000-8000-000000000001";
  assert.ok(okShotPath(`${uid}/feedback-11111111-1111-4111-8111-111111111111.png`, uid));
  assert.ok(!okShotPath(`99999999-0000-4000-8000-000000000001/feedback-11111111-1111-4111-8111-111111111111.png`, uid));
  assert.ok(!okShotPath(`${uid}/../x/feedback-11111111-1111-4111-8111-111111111111.png`, uid));
  assert.ok(!okShotPath(`${uid}/feedback-11111111-1111-4111-8111-111111111111.pdf`, uid));
});

test("the same numbers the database accepts become the same E.164 (invite and account match)", () => {
  for (const v of ["(406) 555-0142", "1-406-555-0142", "+1 406 555 0142", "406.555.0142"]) assert.equal(ok(v), "+14065550142", v);
  assert.equal(ok("+44 7700 900123"), "+447700900123");
  assert.equal(ok("+44 7700 900123", "US"), "+447700900123");
  assert.match(no("555-0142"), /10 digits/);
  assert.match(no("(106) 555-0142"), /area code/); // area code can't start with 1
  assert.match(no("(006) 555-0142"), /area code/); // or 0
  assert.match(no("+1 106 555 0142"), /area code/);
});

test("a country turned off on the admin panel is refused, picked or typed with +", () => {
  const usOnly = [US];
  assert.match(no("07700 900123", "GB", usOnly), /can't text numbers in that country/);
  assert.match(no("+44 7700 900123", "US", usOnly), /can't text numbers in that country/);
  assert.equal(ok("512 555 0123"), "+15125550123");
  assert.equal(countryOfNumber("+353861234567", LIST).code, "IE");
  assert.equal(countryOfNumber("+81312345678", LIST), null);
});
