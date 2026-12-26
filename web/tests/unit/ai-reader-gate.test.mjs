import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

// Every screen action in web/app and in the video app that calls the AI asks first: Stop AI, the monthly cap, and a daily limit.
test("no AI call in web/app runs without a gate before it", () => {
  const web = new URL("../../", import.meta.url);
  const files = (top) => readdirSync(new URL(top, web), { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => top + f)
    .filter((f) => f !== "src/features/video-ai/services/run-vision.ts"); // the caller of runVision holds the gate
  const callers = [...files("app/"), ...files("src/features/video-ai/")]
    .map((f) => [f, readFileSync(new URL(f, web), "utf8")]).filter(([, code]) => /\b(?:answer|readStructured|readFlyer|extractJson|runVision)\(/.test(code));
  assert.ok(callers.length >= 4, `only ${callers.length} found`);
  for (const [f, code] of callers) {
    const call = code.search(/\b(?:answer|readStructured|readFlyer|extractJson|runVision)\(/);
    const gate = code.search(/await (?:aiReaderStop|assertAiAllowed)\(/);
    assert.ok(gate > 0 && gate < call, `${f} calls the AI with no gate before it`);
  }
});
