// Spanish for lines with a number, a name or a date in them, and proof that members' own words stay as typed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { phraseBook, spanishDates, spanishPhrase } from "../../src/core/i18n/es-phrases.ts";

const PHRASES = JSON.parse(readFileSync(new URL("../../src/core/i18n/es-phrases.json", import.meta.url), "utf8"));
const book = phraseBook(PHRASES);
const TEXT = 0, LABEL = 1, BUTTON = 2;
const slots = (s) => s.match(/\{[nx]\}/g) ?? [];

test("every Spanish pattern has the same slots in the same order as the English", () => {
  const wrong = Object.entries(PHRASES).filter(([en, es]) => slots(en).join() !== slots(es).join() || slots(en).length === 0);
  assert.deepEqual(wrong, []);
});

test("every pattern turns a line of its own into Spanish", () => {
  const missed = Object.entries(PHRASES).filter(([en]) => !spanishPhrase(en.replaceAll("{n}", "27").replaceAll("{x}", "Blue"), book, BUTTON));
  assert.deepEqual(missed.map(([en]) => en), []);
});

test("numbers go in whole, commas and decimals included", () => {
  assert.equal(spanishPhrase("Showing 1–24 of about 1,028 stallions", book, TEXT), "Mostrando 1–24 de unos 1,028 sementales");
  assert.equal(spanishPhrase("15.2 hands (62 in, 157 cm)", book, TEXT), "15.2 manos (62 pulgadas, 157 cm)");
  assert.equal(spanishPhrase("Digit 3 of 6", book, LABEL), "Dígito 3 de 6");
});

test("names stay as they are and dates turn Spanish", () => {
  assert.equal(spanishPhrase("Back to Blue Moon", book, LABEL), "Volver a Blue Moon");
  assert.equal(spanishPhrase("Thursday, December 24. Tick each horse when it's fed.", book, TEXT), "jueves, 24 de diciembre. Marca cada caballo cuando haya comido.");
  assert.equal(spanishPhrase("Jan 2, 2027 to Jan 3, 2027 · Blue Town, TX", book, TEXT), "2 ene 2027 a 3 ene 2027 · Blue Town, TX");
  assert.equal(spanishDates("Wednesday, May 6"), "miércoles, 6 de mayo");
  assert.equal(spanishPhrase("Dec 24, 2026, 4:41 PM", book, TEXT), "24 dic 2026, 4:41 PM");
  assert.equal(spanishPhrase("December 2026", book, TEXT), "diciembre de 2026");
  assert.equal(spanishPhrase("Open Friday, December 11", book, LABEL), "Abrir viernes, 11 de diciembre");
  assert.equal(spanishPhrase(", done by 11:59 PM", book, TEXT), ", hecho a las 11:59 PM");
});

test("a member's own words are left alone", () => {
  assert.equal(spanishPhrase("Back to the barn by 6", book, TEXT), null);
  assert.equal(spanishPhrase("I can haul on Dec 24 if you need me", book, TEXT), null);
  for (const horse of ["Open Range", "Follow Me Home", "Show Me The Money", "Back To Black"]) {
    assert.equal(spanishPhrase(horse, book, LABEL), null, horse);
  }
});
