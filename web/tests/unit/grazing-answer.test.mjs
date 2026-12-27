// "Is it safe to graze now?" says nothing until it is filled in, and never gives good news while the page says to call the vet.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { EMPTY_GRAZE_FORM, grazeAnswer } from "../../lib/grazing-answer.ts";

const JULY = 7, filled = { ...EMPTY_GRAZE_FORM, low: "60", hour: "7" };

test("an untouched or half-filled box gives no result, in any month", () => {
  const halves = [{}, { low: "60" }, { hour: "7" }, { hour: "7", low: "   " }, { hour: "7", low: "warm" }, { hour: "7", low: "Infinity" }, { sunny: false, drought: true, hardFreeze: true }];
  for (let month = 1; month <= 12; month++) for (const h of halves) assert.deepEqual(grazeAnswer({ ...EMPTY_GRAZE_FORM, ...h }, month, false), { say: "ask" }, `${month} ${JSON.stringify(h)}`);
});

test("filled in, it gives the same risk as the rules", () => {
  assert.equal(grazeAnswer(filled, JULY, false).risk.level, "lower");
  assert.equal(grazeAnswer({ ...filled, low: "0" }, JULY, false).risk.level, "caution", "zero degrees is an answer, not an empty box");
  assert.equal(grazeAnswer({ ...filled, low: "38", hour: "16", hardFreeze: true }, 10, false).risk.level, "high");
});

test("while the page says to call the vet there is no grazing result at all", () => {
  for (const form of [EMPTY_GRAZE_FORM, filled, { ...filled, low: "38", hour: "16" }]) assert.deepEqual(grazeAnswer(form, JULY, true), { say: "vet" });
});

test("every line of the result has its Spanish", () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  const spanish = JSON.parse(read("../../src/core/i18n/es-ui.json")), screen = read("../../components/health/grazing-helper.tsx");
  const lines = ["Fill this in to get a result", "Type last night's low and pick when the horse will graze.", "Not now: call your vet first", "Pick the time of day",
    "Something above says to call your vet. Keep your horse off rich grass until your vet says otherwise.", "Lower risk right now", "Be careful", "High sugar risk: skip grass or keep it short"];
  for (const line of lines) { assert.ok(screen.includes(line.replaceAll("'", "&apos;")), `on the screen: ${line}`); assert.ok(spanish[line], line); }
});
