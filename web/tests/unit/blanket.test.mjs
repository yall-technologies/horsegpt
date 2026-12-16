// Blanket advice: comfort point, wind chill, wet, clipped, age and body condition.
import { test } from "node:test";
import assert from "node:assert/strict";
import { blanketAdvice, comfortPoint, feelsLike, weatherInput } from "../../lib/blanket.ts";

test("wind chill only applies in the cold and wind", () => {
  assert.equal(feelsLike(70, 20), 70);
  assert.equal(feelsLike(30, 2), 30);
  assert.equal(Math.round(feelsLike(20, 15)), 6); // NWS chart: 20 F at 15 mph feels like 6
});

test("a healthy unclipped adult needs nothing at 30 F, dry", () => {
  const a = blanketAdvice({ tempF: 30, clipped: "none", condition: "good", age: "adult" });
  assert.equal(a.level, "none");
  assert.equal(a.comfortF, 20);
});

test("a full coat in a deep freeze gets a heavy blanket", () => {
  const a = blanketAdvice({ tempF: -10, windMph: 10, clipped: "none", condition: "good", age: "adult" });
  assert.equal(a.level, "heavy");
});

test("clipping moves the comfort point up by 30 degrees", () => {
  assert.equal(comfortPoint({ clipped: "full" }).comfortF, 50);
  assert.equal(comfortPoint({ clipped: "partial" }).comfortF, 35);
  assert.equal(blanketAdvice({ tempF: 40, clipped: "full" }).level, "light");
  assert.equal(blanketAdvice({ tempF: 25, clipped: "full" }).level, "medium");
  assert.equal(blanketAdvice({ tempF: 5, clipped: "full" }).level, "heavy");
});

test("thin, young and old horses blanket sooner; a heavy horse later", () => {
  const base = { tempF: 25, clipped: "none", age: "adult" };
  assert.equal(blanketAdvice({ ...base, condition: "good" }).level, "none");
  assert.equal(blanketAdvice({ ...base, condition: "thin" }).level, "light");
  assert.equal(blanketAdvice({ ...base, condition: "good", age: "senior" }).level, "light");
  assert.equal(blanketAdvice({ tempF: 16, clipped: "none", condition: "heavy", age: "adult" }).level, "none");
});

test("wet weather: waterproof, and a rain sheet for a clipped horse that is warm enough without fill", () => {
  const a = blanketAdvice({ tempF: 65, clipped: "full", wet: true });
  assert.equal(a.level, "sheet");
  assert.equal(a.waterproof, true);
  assert.equal(blanketAdvice({ tempF: 55, clipped: "none", condition: "good", age: "adult", wet: true }).level, "none");
  assert.equal(blanketAdvice({ tempF: 25, clipped: "none", condition: "good", age: "adult", wet: true }).waterproof, true);
});

test("a warm day warns to take it off", () => {
  const a = blanketAdvice({ tempF: 30, clipped: "full", highF: 80 });
  assert.ok(a.cautions.some((c) => /take the blanket off/.test(c)));
});

test("weather input reads the forecast the weather page loads", () => {
  const f = { now: { tempF: 41, windMph: 10, text: "Cloudy" }, days: [{ highF: 52, lowF: 33, rainPct: 70, text: "Rain Likely" }] };
  const w = weatherInput(f);
  assert.equal(w.tempF, 33);
  assert.equal(w.wet, true);
  assert.equal(w.highF, 52);
  assert.equal(weatherInput({ now: { tempF: null, windMph: null, text: "" }, days: [] }), null);
});
