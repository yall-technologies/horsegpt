// Weather at the barn: heat index, wind chill, reading api.weather.gov answers and horse-care warnings.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { careAlerts, heatIndex, parseWind, readForecast, windChill } from "../../lib/weather-core.ts";

const fx = (n) => JSON.parse(readFileSync(new URL(`../fixtures/weather/${n}.json`, import.meta.url), "utf8"));

test("heat index matches the NWS chart", () => {
  assert.equal(Math.round(heatIndex(96, 65)), 121);
  assert.equal(Math.round(heatIndex(90, 50)), 95);
  assert.ok(Math.abs(heatIndex(70, 50) - 69.5) < 1.5, "below 80 it is about the temperature");
});

test("wind chill matches the NWS chart", () => {
  assert.equal(Math.round(windChill(20, 15)), 6);
  assert.equal(windChill(60, 20), 60);
  assert.equal(windChill(20, 2), 20);
});

test("wind speed words", () => {
  assert.equal(parseWind("10 to 15 mph"), 15);
  assert.equal(parseWind("5 mph"), 5);
  assert.equal(parseWind(null), null);
});

test("reads now and the next 3 days", () => {
  const f = readForecast(fx("points"), fx("forecast"), fx("hourly"), "2026-12-16");
  assert.equal(f.place, "Sample Town, TX");
  assert.deepEqual([f.now.tempF, f.now.humidity, f.now.windMph, f.now.text], [28, 70, 15, "Mostly Cloudy"]);
  assert.deepEqual(f.days.map((d) => [d.date, d.name, d.highF, d.lowF, d.rainPct]), [
    ["2026-12-17", "Thursday", 45, 30, 20], ["2026-12-18", "Friday", 52, 41, 80], ["2026-12-19", "Saturday", 48, 33, 60],
  ]);
});

test("a missing or odd answer reads as empty, not a crash", () => {
  const f = readForecast(null, {}, { properties: {} }, "2026-12-16");
  assert.deepEqual([f.place, f.now.tempF, f.days.length], ["", null, 0]);
});

test("cold and wet warnings", () => {
  const f = readForecast(fx("points"), fx("forecast"), fx("hourly"), "2026-12-16");
  const a = careAlerts(f);
  assert.equal(a[0].level, "caution");
  assert.match(a[0].title, /Freezing \(feels like 1[0-9] °F\)/);
  assert.ok(a.some((x) => x.title === "Wet days ahead"));
});

test("heat warnings use heat index and temperature plus humidity", () => {
  const hot = careAlerts({ now: { tempF: 92, humidity: 65, windMph: 5, text: "", icon: null, at: null }, days: [] });
  assert.equal(hot[0].level, "danger");
  const warm = careAlerts({ now: { tempF: 88, humidity: 70, windMph: 5, text: "", icon: null, at: null }, days: [] });
  assert.equal(warm[0].level, "caution");
  const nice = careAlerts({ now: { tempF: 70, humidity: 40, windMph: 5, text: "", icon: null, at: null }, days: [{ date: "x", name: "", highF: 75, lowF: 50, text: "", rainPct: 0 }] });
  assert.deepEqual(nice, []);
  const later = careAlerts({ now: { tempF: 80, humidity: 30, windMph: 5, text: "", icon: null, at: null }, days: [{ date: "x", name: "", highF: 99, lowF: 70, text: "", rainPct: 0 }] });
  assert.equal(later[0].title, "Heat coming");
});
