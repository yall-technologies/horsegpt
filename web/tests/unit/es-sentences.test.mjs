// Unit tests for Spanish sentences that hold a number, a date or a name.   node --test tests/unit/es-sentences.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spanishSentence as es } from "../../src/core/i18n/es-sentences.ts";
import { doseQuestion, startWarnings } from "../../src/features/horse-health/domain/drug-check.ts";
import { baseline, buildTables } from "../../lib/care-report-plus.ts";
import { plainDates } from "../../lib/care-report.ts";
import { longDate, shortDate } from "../../lib/care-dates.ts";

const NSAID = { key: "nsaid", label: "Pain and swelling medicines (NSAIDs)", match: ["bute", "banamine"], words: "Two of these at once can hurt the stomach, gut and kidneys. Ask your vet before giving both." };
const ENGLISH = /\b(already|dose|again|both|horse|plan that|readings|every|once|until|due|expires|temperatures?|vet)\b/i;

test("dates in words have Spanish months", () => {
  assert.deepEqual([longDate("2027-12-01"), shortDate("2026-01-09"), longDate("2026-09-30")].map(es), ["1 dic 2027", "9 ene", "30 sept 2026"]);
});
test("the fever watch", () => {
  const watch = readFileSync(new URL("../../src/features/horse-health/components/watch-list.tsx", import.meta.url), "utf8");
  for (const piece of ["°F. Keep ${name} apart from other horses and call your vet.`", "so far. Last: ${at.last.temp} °F on ${longDate(at.last.on)}.`", "` Ends ${longDate(w.endsOn)}.`", "`Day ${at.day} of ${at.days}`"]) assert.ok(watch.includes(piece), piece);
  assert.equal(es("Day 3 of 14"), "Día 3 de 14");
  assert.equal(es("2 temperatures over 101.5 °F. Keep Dusty Dec apart from other horses and call your vet."), "2 temperaturas de más de 101.5 °F. Mantén a Dusty Dec lejos de los otros caballos y llama a tu veterinario.");
  assert.match(es("One temperature over 101.5 °F. Keep Dusty apart from other horses and call your vet."), /^Una temperatura de más/);
  assert.equal(es("1 temperature so far. Last: 100.2 °F on Dec 27, 2026."), "1 temperatura hasta ahora. Última: 100.2 °F el 27 dic 2026.");
  assert.equal(es("Ends Jan 2, 2027."), "Termina el 2 ene 2027.");
});
test("every medicine warning, for several horses at once, keeps the names and has no English left", () => {
  const onNow = { rows: [{ drug: "Bute", since: "given in the last two days" }, { drug: "Banamine", since: "on a plan that isn't finished" }], failed: true };
  const said = ["Dusty", "Rosa"].flatMap((h) => startWarnings("Bute", onNow, [NSAID]).map((w) => `${h}: ${w}`)).join(" "), out = es(said);
  assert.doesNotMatch(out, ENGLISH);
  assert.equal(out.match(/Bute/g).length, said.match(/Bute/g).length);
  assert.equal(out.match(/Ya toma/g).length, 4);
  assert.match(out, /Rosa: Ya toma Banamine \(medicinas para el dolor/);
});
test("a dose given twice", () => {
  const at = "2026-12-28T12:00:00Z", ask = (by) => es(doseQuestion("Bute", 12, at, { rows: [{ drug: "Bute", at, by }], failed: false }, () => "7:00 AM"));
  assert.match(ask("Dana"), /^Dana ya dio Bute a las 7:00 AM\./);
  assert.match(ask(null), /^Alguien ya dio/);
  assert.doesNotMatch(ask("Dana"), ENGLISH);
});
test("the small words in a care report", () => {
  const rows = [{ date: "2026-06-01", area: "Health", kind: "Coggins test", title: null, details: {}, provider: null, nextDue: "2027-05-01", expires: "2027-06-01", files: 0 }];
  const meds = [12, 24, 72].map((everyHours) => ({ drug: "Bute", dose: "1 g", route: "oral", everyHours, starts: "2026-06-01", ends: "2026-06-09", notes: null }));
  const [papers, med] = buildTables({ rows, readings: [], meds, feed: [], expenses: [] }, ["papers", "meds"]);
  assert.equal(es(plainDates(papers.rows[0][4])), "Toca el 1 may 2027; Vence el 1 jun 2027");
  assert.deepEqual(med.rows.map((r) => es(r[2])), ["1 g, oral, cada 12 horas", "1 g, oral, una vez al día", "1 g, oral, cada 3 días"]);
  assert.equal(es(plainDates(med.rows[0][4])), "Hasta el 9 jun 2026");
  const usual = baseline([1, 2, 3].map((n) => ({ id: String(n), date: "2026-06-01", temp: 100, weight: 1000 })), "2026-01-01");
  for (const u of usual) assert.doesNotMatch(es(u.words), ENGLISH);
});
test("what a member typed stays as it is", () => {
  for (const said of ["Rode Dec 27 in the arena", "May", "Already on the trailer", "Day 3 was good", "Ends well", "Dusty"]) assert.equal(es(said), null, said);
});
test("the screen's Spanish switch uses these sentences", () => {
  assert.match(readFileSync(new URL("../../src/features/app-shell/components/dom-translate.tsx", import.meta.url), "utf8"), /dict\[key\] \?\? spanishSentence\(key\)/);
});
test("what needs you on the health home page, and the day a horse is clear", () => {
  assert.equal(es("Sample Pepper: call your vet"), "Sample Pepper: llama a tu veterinario");
  assert.equal(es("Sample Pepper: positive Coggins test"), "Sample Pepper: prueba de Coggins positiva");
  assert.equal(es("The test on Jan 2, 2027 was positive. This horse can't travel or show. Call your vet now and your state's animal health office."), "La prueba del 2 ene 2027 salió positiva. Este caballo no puede viajar ni competir. Llama a tu veterinario ahora y a la oficina estatal de salud animal.");
  assert.equal(es("Laminitis check saved on Jan 2, 2027."), "Revisión de laminitis guardada el 2 ene 2027.");
  assert.equal(es("Phenylbutazone: 1 more day (clear on Jan 5, 2027)."), "Phenylbutazone: falta 1 día (libre el 5 ene 2027).");
  assert.equal(es("Phenylbutazone: 7 more days (clear on Jan 5, 2027)."), "Phenylbutazone: faltan 7 días (libre el 5 ene 2027).");
});
