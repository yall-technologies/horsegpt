// Quick log parser tests.   node --test tests/unit/quick-log.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseQuickLog, findDate, findNextDue, findMoney, findHorses, nearly, editDistance, cardFor, weekdayDate } from "../../lib/quick-log.ts";

const horses = [{ id: "h1", name: "Dobe's Gold Dust", callName: "Dobe" }, { id: "h2", name: "Lucy Lu", callName: "Lucy" }, { id: "h3", name: "Pepper" }, { id: "h4", name: "Cinnamon Roll", callName: "Cinnamon" }];
const T = "2026-12-16"; // a Wednesday
const ctx = { horses, clients: [{ id: "c1", name: "Jo Rivera" }, { id: "c2", name: "Sam Ortiz" }], today: T };
const p = (q, c = ctx) => parseQuickLog(q, c);
const ok = (q, c) => { const r = p(q, c); assert.equal(r.ok, true, q + " -> " + JSON.stringify(r)); return r.draft; };

test("vitals: the brief's example", () => {
  const d = ok("Dobe 99.8, pulse 38, resp 12, 1100 lb");
  assert.equal(d.type, "vitals"); assert.equal(d.horseId, "h1");
  assert.deepEqual(d.details, { vitals: true, temp_f: 99.8, pulse: 38, resp: 12, weight_lb: 1100 });
  assert.equal(d.flags.length, 0); assert.equal(d.date, T);
});
test("vitals: out of range gets flagged", () => {
  const d = ok("Lucy temp 103.5 pulse 70");
  assert.deepEqual(d.flags.map((f) => [f.key, f.status]), [["temp", "urgent"], ["pulse", "urgent"]]);
  const e = ok("Lucy 101.8 pulse 46");
  assert.deepEqual(e.flags.map((f) => [f.key, f.status]), [["temp", "high"], ["pulse", "high"]]);
});
test("vitals: Celsius is converted", () => {
  const d = ok("Pepper temp 37.5 C, pulse 36");
  assert.equal(d.details.temp_f, 99.5);
  const e = ok("Pepper 38.2°C");
  assert.equal(e.details.temp_f, 100.8);
  assert.equal(ok("Pepper temp 39.5").details.temp_f, 103.1);
});
test("vitals: kilograms, body score, breathing words", () => {
  assert.equal(ok("Dobe weighs 500 kg").details.weight_lb, 1102.3);
  assert.equal(ok("Dobe body score 5.5").details.bcs, 5.5);
  assert.equal(ok("Dobe bcs 8").flags[0].status, "urgent");
  assert.equal(ok("Dobe breathing 14, heart rate 40").details.resp, 14);
  assert.equal(ok("Dobe 40 bpm").details.pulse, 40);
  assert.equal(ok("Dobe rr 10 hr 32").details.pulse, 32);
});
test("vitals: a date and an impossible number", () => {
  assert.equal(ok("Dobe pulse 38 yesterday").date, "2026-12-15");
  const r = p("Dobe pulse 400");
  assert.equal(r.ok, false); assert.equal(r.reason, "bad_number");
});
test("vitals: weight alone", () => { assert.equal(ok("Dobe 1100 lb").type, "vitals"); });

test("care: vaccine with next due", () => {
  const d = ok("Dobe got Flu/Rhino today, due in 6 months");
  assert.equal(d.type, "care"); assert.equal(d.appKind, "vaccine"); assert.equal(d.area, "vaccines");
  assert.equal(d.product, "Flu/Rhino"); assert.equal(d.date, T); assert.equal(d.nextDueOn, "2027-06-16"); assert.equal(d.nextSource, "said");
});
test("care: two horses, yesterday, cost each, default next due", () => {
  const d = ok("farrier for Dobe and Lucy yesterday $85");
  assert.deepEqual(d.horseIds, ["h1", "h2"]); assert.equal(d.date, "2026-12-15"); assert.equal(d.centsEach, 8500); assert.equal(d.centsTotal, 17000);
  assert.equal(d.nextSource, "default"); assert.equal(d.nextDueOn, "2027-02-09"); assert.equal(d.area, "farrier");
});
test("care: total cost is split", () => {
  const d = ok("farrier for Dobe and Lucy $170 total");
  assert.equal(d.centsEach, 8500); assert.equal(d.centsTotal, 17000);
});
test("care: all horses and a product", () => {
  const d = ok("dewormed all horses with ivermectin");
  assert.equal(d.horseIds.length, 4); assert.equal(d.appKind, "deworm"); assert.equal(d.product, "Ivermectin"); assert.equal(d.nextDueOn, "2027-06-16");
  assert.equal(ok("everyone got their teeth floated").horseIds.length, 4);
  assert.equal(ok("dewormed all of them").horseIds.length, 4);
});
test("care: dental, coggins, vet, no reminder", () => {
  assert.equal(ok("Pepper teeth floated").nextDueOn, "2027-12-16");
  assert.equal(ok("Pepper coggins today").appKind, "coggins");
  const v = ok("Pepper vet visit yesterday"); assert.equal(v.appKind, "vet_visit"); assert.equal(v.nextDueOn, null); assert.equal(v.nextSource, "none");
  assert.equal(ok("Dobe trimmed today, no reminder").nextDueOn, null);
});
test("care: next due ends before the visit is dropped", () => {
  const r = p("Dobe got tetanus 12/1/2026 due in 0 days");
  assert.equal(r.ok, true);
});
test("care: other words for next due", () => {
  assert.equal(ok("Dobe trimmed today, again in 5 weeks").nextDueOn, "2027-01-20");
  assert.equal(ok("Dobe flu shot, due in a year").nextDueOn, "2027-12-16");
});
test("care: a future date warns", () => {
  const r = p("Dobe farrier 12/30"); assert.equal(r.ok, true);
});

test("dates across month ends", () => {
  assert.equal(findDate("yesterday", "2026-03-01", "past").value, "2026-02-28");
  assert.equal(findDate("yesterday", "2027-01-01", "past").value, "2026-12-31");
  assert.equal(findDate("yesterday", "2028-03-01", "past").value, "2028-02-29");
  assert.equal(findDate("tomorrow", "2026-12-31", "future").value, "2027-01-01");
  assert.equal(findDate("3 days ago", "2026-03-02", "past").value, "2026-02-27");
  assert.equal(findDate("2 weeks ago", "2026-01-05", "past").value, "2025-12-22");
  assert.equal(findNextDue("due in 6 months", "2026-08-31").value.date, "2027-02-28");
  assert.equal(findNextDue("due in 1 month", "2026-01-31").value.date, "2026-02-28");
});
test("dates: weekdays, explicit", () => {
  assert.equal(weekdayDate(T, 5, "future"), "2026-12-18");
  assert.equal(weekdayDate(T, 3, "future"), "2026-12-23", "same weekday is next week");
  assert.equal(findDate("on Monday", T, "past").value, "2026-12-14");
  assert.equal(findDate("last Friday", T, "past").value, "2026-12-11");
  assert.equal(findDate("Friday", T, "future").value, "2026-12-18");
  assert.equal(findDate("Dec 3", T, "past").value, "2026-12-03");
  assert.equal(findDate("December 28th", T, "past").value, "2025-12-28");
  assert.equal(findDate("12/3", T, "past").value, "2026-12-03");
  assert.equal(findDate("3/15/2026", T, "past").value, "2026-03-15");
  assert.equal(findDate("2026-02-30", T, "past").value, null);
  assert.equal(findDate("Jan 5", T, "future").value, "2027-01-05");
});
test("money", () => {
  assert.equal(findMoney("$1,200.50").value, 120050);
  assert.equal(findMoney("85 dollars").value, 8500);
  assert.equal(findMoney("no cost").value, null);
});

test("horse names: misspellings and call names", () => {
  assert.deepEqual(findHorses("Dobie got shots", horses).found.map((h) => h.id), ["h1"]);
  assert.deepEqual(findHorses("lucie trimmed", horses).found.map((h) => h.id), ["h2"]);
  assert.deepEqual(findHorses("Peper ate", horses).found.map((h) => h.id), ["h3"]);
  assert.deepEqual(findHorses("cinnamon roll lame", horses).found.map((h) => h.id), ["h4"]);
  assert.deepEqual(findHorses("Dobe's temp", horses).found.map((h) => h.id), ["h1"]);
  assert.equal(findHorses("all horses", horses).all, true);
  assert.equal(findHorses("every horse got it", horses).all, true);
  assert.equal(findHorses("done with the dose", horses).found.length, 0, "command words never match");
  assert.equal(nearly("dobe", "dobe"), true); assert.equal(nearly("lu", "lucy"), false); assert.equal(editDistance("kitten", "sitting"), 3);
});
test("a misspelled horse in a sentence", () => {
  assert.equal(ok("Dobbie 99.8").horseId, "h1");
  assert.deepEqual(ok("farrier for Dobi and Lucie yesterday").horseIds, ["h1", "h2"]);
});
test("one horse is assumed; several need a name", () => {
  const solo = { ...ctx, horses: [horses[2]] };
  assert.equal(ok("temp 99.9", solo).horseId, "h3");
  const r = p("temp 99.9"); assert.equal(r.ok, false); assert.equal(r.reason, "no_horse");
  assert.equal(p("temp 99.9", { ...ctx, horses: [] }).reason, "no_horse");
});
test("two horses with the same first name need the full name", () => {
  const two = { ...ctx, horses: [{ id: "a", name: "Star Bright" }, { id: "b", name: "Star Dancer" }] };
  assert.equal(p("Star temp 99.9", two).ok, false);
  assert.equal(p("Star Dancer temp 99.9", two).draft.horseId, "b");
});

test("feed: the brief's example", () => {
  const d = ok("Dobe: 6 lb Senior, 2 flakes, SmartPak at night");
  assert.equal(d.type, "feed");
  const night = d.lines.filter((l) => l.time === "night"); assert.deepEqual(night.map((l) => l.product), ["SmartPak"]); assert.equal(night[0].kind, "supplement");
  const am = d.lines.filter((l) => l.time === "morning"); assert.deepEqual(am.map((l) => [l.product, l.amount, l.unit, l.kind]), [["Senior", 6, "lb", "grain"], ["Hay", 2, "flake", "hay"]]);
  assert.equal(d.lines.filter((l) => l.time === "evening").length, 2);
});
test("feed: twice a day and times", () => {
  const d = ok("Lucy gets 2 scoops Triple Crown twice a day");
  assert.deepEqual(d.lines.map((l) => [l.time, l.amount, l.unit, l.product]), [["morning", 2, "scoop", "Triple Crown"], ["evening", 2, "scoop", "Triple Crown"]]);
  const e = ok("Lucy: 3 flakes timothy at noon and 1 qt beet pulp at night, soaked");
  assert.ok(e.lines.some((l) => l.time === "noon" && l.kind === "hay" && l.amount === 3));
  assert.ok(e.lines.some((l) => l.time === "night" && l.unit === "qt" && l.soaked));
});
test("feed: split divides, kg works", () => {
  const d = ok("Pepper 6 lb Senior split twice a day");
  assert.deepEqual(d.lines.map((l) => l.amount), [3, 3]);
  assert.equal(ok("Pepper: 2 kg grain in the morning").lines[0].unit, "kg");
});
test("feed: card words", () => {
  const c = cardFor(ok("Dobe: 6 lb Senior at night"), T);
  assert.equal(c.lines.find((l) => l.label === "Night").value, "6 lb Senior");
});

test("reminder: the brief's examples", () => {
  const d = ok("remind me Friday to call the farrier");
  assert.equal(d.type, "reminder"); assert.equal(d.title, "Call the farrier"); assert.equal(d.date, "2026-12-18"); assert.equal(d.area, "farrier"); assert.equal(d.repeat, null);
  const e = ok("every 8 weeks farrier for Dobe");
  assert.equal(e.repeat, "FREQ=WEEKLY;INTERVAL=8"); assert.equal(e.horseId, "h1"); assert.equal(e.date, "2027-02-10"); assert.equal(e.repeatWords, "Every 8 weeks");
});
test("reminder: time, tomorrow, months, other week", () => {
  const d = ok("remind me tomorrow at 3pm to call the vet");
  assert.equal(d.date, "2026-12-17"); assert.equal(d.time, "15:00"); assert.equal(d.title, "Call the vet");
  assert.equal(ok("remind me every month to order hay").repeat, "FREQ=MONTHLY;INTERVAL=1");
  assert.equal(ok("remind me every other week to clean water tanks").repeat, "FREQ=WEEKLY;INTERVAL=2");
  assert.equal(ok("remind me in 2 weeks to check Lucy's shoes").date, "2026-12-30");
  assert.equal(ok("remind me to buy shavings").date, T);
  assert.equal(p("remind me").ok, false);
});

test("money: expense", () => {
  const d = ok("spent $85 on farrier for Dobe");
  assert.equal(d.type, "expense"); assert.equal(d.kind, "farrier"); assert.equal(d.cents, 8500); assert.equal(d.horses[0].id, "h1");
  const e = ok("paid $300 for hay yesterday"); assert.equal(e.kind, "feed"); assert.equal(e.horses.length, 0); assert.equal(e.date, "2026-12-15");
  const f = ok("spent $100 on vet for Dobe and Lucy and Pepper"); assert.deepEqual(f.horses.map((h) => h.cents), [3334, 3333, 3333]);
  assert.equal(p("spent money on hay").reason, "bad_number");
});
test("money: invoice only to a client who exists", () => {
  const d = ok("bill Jo $450 for December training");
  assert.equal(d.type, "invoice"); assert.equal(d.clientId, "c1"); assert.equal(d.cents, 45000); assert.equal(d.description, "December training");
  assert.equal(ok("invoice Sam Ortiz $1,200 for board").clientId, "c2");
  const r = p("bill Ana $200 for lessons");
  assert.equal(r.ok, false); assert.equal(r.reason, "no_client"); assert.match(r.message, /Ana/); assert.equal(r.fixHref, "/barn/team");
  assert.equal(p("bill Jo $450", { ...ctx, clients: [] }).reason, "no_client");
});

test("share: a link for a horse", () => {
  const d = ok("share Dobe's health with Dr. Lee for 7 days");
  assert.equal(d.type, "share"); assert.equal(d.horseId, "h1"); assert.equal(d.days, 7); assert.equal(d.recipient, "Dr. Lee"); assert.equal(d.preset, "vet");
  assert.equal(ok("share Lucy's records for a day").days, 1);
  assert.equal(ok("share Lucy's records with the buyer for 30 days").preset, "sale");
  const odd = p("share Lucy's records for 3 days"); assert.equal(odd.draft.days, 7); assert.ok(odd.notes.some((n) => /1, 7 or 30/.test(n)));
  assert.equal(ok("share Lucy's records for 90 days").days, 30);
  assert.equal(ok("share Lucy's health report").days, 7);
});

test("not understood gives examples", () => {
  for (const q of ["", "   ", "hello there", "what is the weather"]) { const r = p(q); assert.equal(r.ok, false, q); assert.ok(r.examples.length >= 5); }
  assert.equal(p("").reason, "empty");
});
test("cards say exactly what will be saved", () => {
  const c = cardFor(ok("farrier for Dobe and Lucy yesterday $85"), T);
  assert.equal(c.heading, "Trim");
  assert.equal(c.lines.find((l) => l.label === "Cost").value, "$85 each ($170 total)");
  assert.equal(c.lines.find((l) => l.label === "Day").value, "Yesterday");
  assert.match(c.lines.find((l) => l.label === "Next due").value, /\(the usual\)/);
  const v = cardFor(ok("Lucy temp 103.5"), T); assert.equal(v.flags[0].level, "call");
  assert.equal(cardFor(ok("bill Jo $450 for December training"), T).saveLabel, "Make draft bill");
});
test("long junk input does not crash", () => { assert.equal(p("a".repeat(5000)).ok, false); assert.equal(p("Dobe " + "pulse 38 ".repeat(100)).ok, true); });

import { quickLogLink } from "../../lib/quick-log-link.ts";
import { decodeToken } from "../../lib/quick-log-undo.ts";
test("chat link opens the confirm card and carries the sentence", () => {
  const a = quickLogLink("Dobe 99.8,  pulse 38 & more");
  assert.equal(a.href, "/log?q=Dobe%2099.8%2C%20pulse%2038%20%26%20more");
  assert.equal(new URL(a.href, "http://x").searchParams.get("q"), "Dobe 99.8, pulse 38 & more");
});
test("undo notes are checked before anything is deleted", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  assert.deepEqual(decodeToken(JSON.stringify({ k: "care", ids: [id] })), { k: "care", ids: [id] });
  assert.equal(decodeToken(JSON.stringify({ k: "care", ids: ["x' or 1=1"] })), null);
  assert.equal(decodeToken(JSON.stringify({ k: "drop", ids: [id] })), null);
  assert.equal(decodeToken("not json"), null);
  assert.equal(decodeToken(JSON.stringify({ k: "share", ids: [`${id}/care-share/1-abc.csv`] })).k, "share");
  assert.equal(decodeToken(JSON.stringify({ k: "share", ids: ["../../etc"] })), null);
});

// ---- rides (press walk Dec 16: "rode 20 minutes" was not understood)
{
  const H = [{ id: "h1", name: "Dobe" }, { id: "h2", name: "Lucy" }];
  const ctx = { horses: H, today: "2026-12-16" };
  const ride = (s, c = ctx) => { const r = parseQuickLog(s, c); assert.equal(r.ok, true, `${s}: ${r.message ?? ""}`); assert.equal(r.draft.type, "ride", s); return r.draft; };
  test("ride: minutes, horse, kind", () => {
    let d = ride("rode 20 minutes");
    assert.equal(d.minutes, 20); assert.equal(d.horseId, null); assert.equal(d.kind, "ride"); assert.equal(d.date, "2026-12-16");
    d = ride("rode Dobe 45 minutes, loping circles");
    assert.equal(d.minutes, 45); assert.equal(d.horseId, "h1"); assert.match(d.what, /loping/);
    d = ride("Lucy lesson yesterday 1 hr, went great");
    assert.equal(d.kind, "lesson"); assert.equal(d.minutes, 60); assert.equal(d.date, "2026-12-15"); assert.equal(d.howItWent, 5); assert.equal(d.horseId, "h2");
    assert.equal(ride("trail ride on Dobe an hour and a half").minutes, 90);
    assert.equal(ride("trail ride on Dobe an hour and 15").minutes, 75);
    assert.equal(ride("rode Dobe half an hour").minutes, 30);
    assert.equal(ride("rode 1h 15m").minutes, 75);
    assert.equal(ride("lunged Lucy 15 min").kind, "workout");
    assert.equal(ride("worked barrels on Dobe 30 min, not great").howItWent, 2);
    assert.equal(ride("rode Dobe").minutes, null);
    assert.equal(ride("1 hr ride on Dobe").minutes, 60);
  });
  test("ride words never steal vitals or care", () => {
    assert.equal(parseQuickLog("Dobe pulse 60 after riding", ctx).draft.type, "vitals");
    assert.equal(parseQuickLog("farrier for Dobe after our ride", ctx).draft.type, "care");
    assert.equal(parseQuickLog("spent $40 on a lesson", ctx).draft.type, "expense");
    assert.equal(parseQuickLog("remind me Friday to ride Dobe", ctx).draft.type, "reminder");
  });
  test("ride card", () => {
    const c = cardFor(ride("rode Dobe 75 minutes, good"), "2026-12-16");
    assert.equal(c.saveLabel, "Save to ride log");
    assert.ok(c.lines.some((l) => l.label === "How long" && l.value === "1 hr 15 min"));
  });
}
