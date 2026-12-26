// Unit tests for the Plans page: "what each plan replaces" arithmetic and the checkout consent gate.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  REPLACES, SOURCES_SHEET_URL, PRICES_CHECKED, totalMonthlyCents, totalYearlyCents, coverage, coveredItems,
  monthlyDifferenceCents, replacesOneLiner, usd, INVITE_EARN_TEXT,
} from "../../src/core/plans/replaces.ts";
import { PLAN_ROWS } from "./fixtures/plan-rows.mjs";
import { checkoutGate, consentText, parseSeats, toCatalog, priceFor, orderTotalCents, FREE_FOR_EVERYONE, featuresFor, accountPlanName } from "../../src/features/plans-billing/domain/plan-catalog.ts";

test("replaces: the seven sourced prices add up to $44.28 a month and $531.40 a year", () => {
  assert.equal(REPLACES.length, 7);
  assert.deepEqual(REPLACES.map((r) => [r.app, r.monthlyCents]), [
    ["Equibase Today's Racing", 299], ["Sirely", 333], ["Stable Secretary", 199], ["Trello", 600],
    ["Showing Mobile", 499], ["Lead Change", 1999], ["Gemini", 499],
  ]);
  assert.equal(totalMonthlyCents(), 4428);
  assert.equal(usd(totalMonthlyCents()), "$44.28");
  assert.equal(totalYearlyCents(), 53140); // Sirely is $40 a year, the rest 12 x monthly
  assert.equal(usd(totalYearlyCents(), { cents: true }), "$531.40");
});

test("replaces: every row names its source and the check date, and links the sources sheet", () => {
  for (const r of REPLACES) {
    assert.ok(r.sourceName.length > 1, r.key);
    assert.equal(r.sourceChecked, "prices checked Dec 16, 2026");
    assert.match(r.sourceUrl, /^https:\/\/(apps\.apple\.com\/us\/app\/|sirelyequine\.com|stablesecretary\.com|trello\.com|gemini\.google)/);
  }
  assert.match(SOURCES_SHEET_URL, /^https:\/\/docs\.google\.com\/spreadsheets\/d\/1WPToRo4LrG5YbuxZ82Ge1c5vXEPwKPNU2F4NyJkKuuk\//);
  assert.equal(PRICES_CHECKED, "prices checked Dec 16, 2026");
});

test("replaces: every app area is free on every plan; only AI chat is limited on Free", () => {
  assert.equal(coverage("free", "chat"), "limited");
  for (const r of REPLACES.filter((x) => x.key !== "chat")) assert.equal(coverage("free", r.key), "yes");
  assert.equal(coveredItems("free").length, 6);
  for (const p of ["starter", "plus", "pro", "max", "business"]) assert.equal(coveredItems(p).length, 7);
});

test("replaces: differences are plain subtraction", () => {
  assert.equal(monthlyDifferenceCents(800), 3628); // Starter $8
  assert.equal(monthlyDifferenceCents(2000), 2428); // Plus $20
  assert.equal(monthlyDifferenceCents(10000), -5572); // Pro costs more
  assert.equal(usd(800, { cents: true }), "$8.00");
  assert.equal(usd(800), "$8");
  const line = replacesOneLiner();
  assert.ok(line.includes("$44.28 a month") && /everything in horsegpt is free/i.test(line) && /more ai/i.test(line), line);
  assert.ok(!/save|%|unlock|seamless/i.test(line + INVITE_EARN_TEXT));
  assert.ok(INVITE_EARN_TEXT.includes("the invite program") && /coming soon/i.test(INVITE_EARN_TEXT));
});

test("catalog: no rows means no plans (no copy of the numbers in code)", () => {
  assert.deepEqual(toCatalog(null), []);
  assert.deepEqual(toCatalog([]), []);
});

test("catalog: six plans with the table prices; Business is per seat ($25 a month, $250 a year)", () => {
  const plans = toCatalog(PLAN_ROWS);
  assert.deepEqual(plans.map((p) => [p.slug, p.monthlyCents, p.yearlyCents]), [
    ["free", 0, 0], ["starter", 800, 8000], ["plus", 2000, 20000], ["pro", 10000, 100000], ["max", 20000, 200000], ["business", 2500, 25000],
  ]);
  assert.equal(plans.find((p) => p.slug === "business").perSeat, true);
  assert.equal(plans.find((p) => p.slug === "free").dailyCap, 3);
  assert.equal(priceFor(plans[2], "year"), 20000);
  assert.equal(orderTotalCents(2500, 4), 10000);
  // Rows from the database win; inactive or unknown plans are left out.
  const rows = PLAN_ROWS.map((r) => (r.slug === "max" ? { ...r, active: false } : r)).concat([{ ...PLAN_ROWS[1], slug: "mystery" }]);
  assert.deepEqual(toCatalog(rows).map((p) => p.slug), ["free", "starter", "plus", "pro", "business"]);
  // Plans list AI limits only (every app feature is free on every plan).
  assert.ok(plans[0].features[0].startsWith("3 AI questions a day"));
  assert.ok(plans.find((p) => p.slug === "business").features[0].includes("for each seat"));
  for (const p of plans) assert.ok(!p.features.some((f) => /records|barn|calendar|results|pedigree|lookups/i.test(f) && !/AI reads/.test(f)), p.slug);
});

test("AI limits: every limit rises (or stays) from Free to Max, and free-for-everyone lists the app areas", () => {
  const order = ["free", "starter", "plus", "pro", "max"];
  const by = Object.fromEntries(PLAN_ROWS.map((r) => [r.slug, r]));
  const num = (v) => (v === null ? Infinity : v);
  for (const k of ["photo_pdf_per_day", "deep_per_day", "paper_reads_per_day", "research_per_month", "storage_gb"])
    for (let i = 1; i < order.length; i++) assert.ok(num(by[order[i]][k]) >= num(by[order[i - 1]][k]), `${k} ${order[i]}`);
  assert.deepEqual(featuresFor(by.free).slice(2, 3), ["HorseGPT Fast answers"]);
  assert.ok(featuresFor(by.plus).includes("HorseGPT Deep on every question"));
  const areas = FREE_FOR_EVERYONE.map((g) => g.area);
  for (const a of ["Horses", "Results", "Barn", "Business", "Buy and sell", "People", "Files", "Invites"]) assert.ok(areas.includes(a), a);
});

test("consent gate: the renewal box must be ticked before checkout", () => {
  const base = { plan: "plus", interval: "month", seats: "1", price: 2000 };
  const no = checkoutGate({ ...base, consent: false });
  assert.equal(no.ok, false);
  assert.equal(no.field, "consent");
  assert.equal(checkoutGate({ ...base, consent: undefined }).ok, false);
  assert.equal(checkoutGate({ ...base, consent: "yes" }).ok, false);
  assert.deepEqual(checkoutGate({ ...base, consent: true }), { ok: true, plan: "plus", interval: "month", seats: 1 });
});

test("consent gate: wording follows the interval", () => {
  assert.equal(consentText("month"), "Renews every month until you cancel. Cancel any time in Manage billing.");
  assert.equal(consentText("year"), "Renews every year until you cancel. Cancel any time in Manage billing.");
});

test("consent gate: Free, the current plan and unpriced plans never reach checkout", () => {
  assert.equal(checkoutGate({ plan: "free", interval: "month", seats: 1, consent: true, price: 0 }).field, "plan");
  assert.equal(checkoutGate({ plan: "plus", interval: "month", seats: 1, consent: true, price: 2000, current: "plus" }).field, "plan");
  assert.equal(checkoutGate({ plan: "business", interval: "year", seats: 2, consent: true, price: null }).field, "plan");
});

test("consent gate: Business seats are whole numbers 1 to 500; other plans are 1 seat", () => {
  const biz = (seats) => checkoutGate({ plan: "business", interval: "year", seats, consent: true, price: 25000 });
  assert.deepEqual(biz("12"), { ok: true, plan: "business", interval: "year", seats: 12 });
  for (const bad of ["0", "501", "2.5", "", "abc", "-3"]) assert.equal(biz(bad).field, "seats", bad);
  assert.equal(parseSeats(" 7 "), 7);
  assert.equal(checkoutGate({ plan: "pro", interval: "month", seats: "99", consent: true, price: 10000 }).seats, 1);
  // Seats are checked before consent, so the first problem shown is the one at the top of the form.
  assert.equal(checkoutGate({ plan: "business", interval: "month", seats: "0", consent: false, price: 2500 }).field, "seats");
});

test("invite message: link, what it replaces, and the invite-earnings block", async () => {
  const { inviteMessage } = await import("../../src/features/invites-affiliates/domain/invite-message.ts");
  const m = inviteMessage({ email: "pat@example.com", link: "https://horsegpt.com/join/AbC123", origin: "https://horsegpt.com" });
  assert.ok(m.startsWith("You're invited to HorseGPT. This link is just for you (pat@example.com) and works once: https://horsegpt.com/join/AbC123"));
  assert.ok(m.includes("$44.28 a month together (prices checked Dec 16, 2026)"));
  assert.ok(m.includes("Everything in HorseGPT is free; you pay only if you want more AI."));
  assert.ok(m.includes("through the invite program. Earnings: coming soon."));
  assert.ok(m.includes("I may earn from subscriptions on HorseGPT."), "disclosure from /legal/invite-program");
  assert.ok(m.includes("https://horsegpt.com/legal/invite-program"));
  assert.ok(!/\$\d+(\.\d\d)? (earned|in earnings)/i.test(m), "no earnings amounts");
});

test("storage: each plan's GB (from the table) shows on its plan card", () => {
  const cat = toCatalog(PLAN_ROWS);
  for (const p of cat) assert.ok(p.features.some((f) => f.startsWith(`${PLAN_ROWS.find((r) => r.slug === p.slug).storage_gb.toLocaleString("en-US")} GB for photos and videos`)), p.slug);
  assert.ok(cat.find((p) => p.slug === "business").features.includes("100 GB for photos and videos for each seat"));
});

test("account menu plan label comes from my_plan() only (one plan record), Free = null", () => {
  assert.equal(accountPlanName("plus", "Plus"), "Plus");
  assert.equal(accountPlanName("pro", null), "Pro"); // vetfarrier: Pro by plan grant, name from the catalog
  assert.equal(accountPlanName("free", "Free"), null);
  assert.equal(accountPlanName(undefined, undefined), null);
  assert.equal(accountPlanName(null, null), null);
});
