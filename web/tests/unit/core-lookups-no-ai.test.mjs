import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { WEB, screensUnder, short, tracer } from "./harness/ai-reach.mjs";

// The core lookups answer from the database alone. If one of their screens could ever run an AI call, however many
// files away, this fails and prints the way there. What opens in the browser is checked in tests/e2e/core-lookups-no-ai.spec.ts.
const LOOKUPS = {
  "horse and pedigree search": ["(app)/horse", "(app)/horses", "(app)/search", "(app)/stallions", "(app)/sires", "(app)/breeding/stallion", "(app)/wiki"],
  "farm directory": ["(app)/businesses", "(app)/directory"],
  "rider directory": ["(app)/person", "(app)/results", "(app)/standings", "open/results"],
  "event directory": ["(app)/events", "(app)/event"],
  HorsePage: ["(app)/h", "(app)/p", "(app)/u", "(app)/pages", "(app)/profiles", "card", "tag"],
  Meet: ["(app)/meet"],
  "Race picks": ["(app)/race-picks", "(app)/racing"],
  "Coggins date check": ["(app)/health/coggins", "(app)/health/papers", "(app)/health/shots", "(app)/producer/events"],
};
// The two paper readers that sit inside those folders. Both are asked only when a member hands over a paper.
const FLYER_READER = "app/(app)/events/import/page.tsx";
const COGGINS_READER = "app/(app)/health/coggins/actions.ts#readCogginsAction";
// The optional chat on every screen. It asks only when a member sends a question.
const ASK_HORSEGPT = "src/features/chat-ai/components/page-helper.tsx#PageHelper";

const now = tracer();
const screens = (folders) => folders.flatMap(screensUnder).filter((f) => short(f) !== FLYER_READER);

for (const [name, folders] of Object.entries(LOOKUPS)) {
  test(`${name} never runs an AI call`, () => {
    for (const f of folders) assert.ok(screensUnder(f).length, `${f} has no screens: was it moved?`);
    const { found } = now.waysToAi(screens(folders), [COGGINS_READER]);
    assert.deepEqual(found, [], `${name} has to work with every AI off`);
  });
}

test("the frame around every screen runs no AI but the optional chat", () => {
  assert.deepEqual(now.waysToAi([`${WEB}/app/(app)/layout.tsx`, `${WEB}/app/layout.tsx`], [ASK_HORSEGPT]).found, []);
});

test("saving a Coggins and working out its dates runs no AI", () => {
  assert.deepEqual(now.waysToAi([`${WEB}/app/(app)/health/coggins/actions.ts#saveCogginsAction`]).found, []);
});

// The check itself is checked: it has to see the AI where there is one, and a call planted deep under a lookup.
test("the check sees the AI in chat, in both paper readers and behind an /api address", () => {
  const reaches = (start) => now.waysToAi([start]).found.length > 0;
  for (const f of ["app/(app)/chat/page.tsx", FLYER_READER, COGGINS_READER, ASK_HORSEGPT, "app/api/uploads/route.ts", "app/(app)/market/new/page.tsx"]) {
    assert.ok(reaches(`${WEB}/${f}`), `${f} asks the AI, and the check missed it`);
  }
});

const PLANTS = {
  "a call through the AI core": (s) => `import { answer as ask } from "@core/ai";\n${s.replace(/(export async function searchEntities\([^{]*\{)/, "$1 await ask({} as never);")}`,
  "a call loaded later": (s) => s.replace(/(export async function searchEntities\([^{]*\{)/, '$1 const core = await import("@core/ai"); await core.answer({} as never);'),
  "a call straight to an AI address": (s) => s.replace(/(export async function searchEntities\([^{]*\{)/, '$1 await fetch("https://ai.example.test/v1/chat/completions");'),
  "a call through the app's own chat address": (s) => s.replace(/(export async function searchEntities\([^{]*\{)/, '$1 await fetch("/api/chat");'),
};
for (const [what, plant] of Object.entries(PLANTS)) {
  test(`the check catches ${what} planted under horse search`, () => {
    const file = `${WEB}/lib/data/entities.ts`;
    const before = readFileSync(file, "utf8");
    const after = plant(before);
    assert.match(after, /searchEntities\([^{]*\{ (await|const core)/, "nothing was planted");
    const { found } = tracer(new Map([[file, after]])).waysToAi([`${WEB}/app/(app)/horse/page.tsx`]);
    assert.ok(found.length > 0 && found.every((way) => way.includes("lib/data/entities.ts#searchEntities")), found.join("\n") || "missed");
  });
}
