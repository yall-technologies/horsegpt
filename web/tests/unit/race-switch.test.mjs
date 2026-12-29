import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

// The app_racing_fan switch closes Race picks only if every way in asks for it. A new action, file or AI lookup that forgets fails here.
const web = new URL("../../", import.meta.url), read = (p) => readFileSync(new URL(p, web), "utf8");
const under = (dir) => readdirSync(new URL(dir, web), { recursive: true }).map((f) => `${dir}/${f}`);

test("both page trees sit inside the switch", () => {
  for (const d of ["race-picks", "fan"]) assert.match(read(`app/(app)/${d}/layout.tsx`), /export default RaceGate;/, d);
});

test("every action asks before it does anything", () => {
  const files = under("src/features/racing-fan/actions").filter((f) => f.endsWith(".ts"));
  assert.ok(files.length >= 16, `${files.length} actions`);
  for (const f of files) {
    const bodies = [...read(f).matchAll(/export async function \w+\([^\n]*\{\n([^\n]*)/g)].map((m) => m[1]);
    assert.ok(bodies.length, f);
    for (const first of bodies) assert.match(first, /if \(!\(await raceOn\(\)\)\) return/, f);
  }
});

test("every file a member can open asks too", () => {
  const routes = ["race-picks", "fan"].flatMap((d) => under(`app/(app)/${d}`)).filter((f) => f.endsWith("route.ts"));
  assert.equal(routes.length, 2);
  for (const f of routes) assert.match(read(f), /if \(!\(await raceOn\(\)\)\) return/, f);
});

test("every AI lookup asks first", () => {
  const s = read("src/features/racing-fan/services/ai-tools.ts");
  assert.equal(s.match(/execute: async/g).length, s.match(/=> \{\n\s+if \(!\(await raceOn\(\)\)\) return SWITCHED_OFF;/g).length);
});

test("the switched-off words are in Spanish too", () => {
  const es = JSON.parse(read("src/core/i18n/es-ui.json"));
  const words = [...read("src/features/racing-fan/components/race-gate.tsx").matchAll(/(?:title|body)="([^"]+)"/g), ...read("src/features/racing-fan/data/race-on.ts").matchAll(/OFF_NOTE = "([^"]+)"/g)].map((m) => m[1]);
  assert.equal(words.length, 3);
  for (const w of words) assert.ok(es[w], w);
});
