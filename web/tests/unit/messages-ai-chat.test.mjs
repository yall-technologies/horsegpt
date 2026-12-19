// Messages W29: the AI replies are read strictly, @HorseGPT is only a leading mention, and nothing an AI piece
// makes is written to the database (catch-up, help-write and sticker services call no insert/save function).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { parseCatchUp, parseHelpWrite, parseCaption, askHorseGpt, isHelpMode, CAPTION_MAX } from "../../src/features/messages/domain/ai-chat.ts";

test("catch-up points keep text, drop unknown ids, refuse empty", () => {
  assert.deepEqual(parseCatchUp({ points: [{ text: " Vet at nine ", id: "a" }, { text: "Hay", id: "zzz" }, { text: " " }] }, ["a"]),
    [{ text: "Vet at nine", id: "a" }, { text: "Hay", id: null }]);
  assert.equal(parseCatchUp({ points: [] }, []), null);
  assert.equal(parseCatchUp("nope", []), null);
});

test("help-write and captions", () => {
  assert.equal(parseHelpWrite({ text: " Fixed. " }), "Fixed.");
  assert.equal(parseHelpWrite({}), null);
  assert.equal(parseCaption({ caption: "x".repeat(99) })?.length, CAPTION_MAX);
  assert.ok(isHelpMode("shorten") && !isHelpMode("rewrite"));
});

test("@HorseGPT only when the message starts with it", () => {
  assert.equal(askHorseGpt("@HorseGPT when is the bay due for shoes?"), "when is the bay due for shoes?");
  assert.equal(askHorseGpt("  @horsegpt: hay price"), "hay price");
  assert.equal(askHorseGpt("ask @HorseGPT later"), null);
  assert.equal(askHorseGpt("@HorseGPT"), null);
});

test("AI pieces store nothing (BL-29)", () => {
  const dir = new URL("../../src/features/messages/services/", import.meta.url).pathname;
  for (const f of ["make-catch-up.ts", "help-write.ts", "sticker-caption.ts"]) {
    const src = readFileSync(dir + f, "utf8");
    assert.doesNotMatch(src, /\.insert\(|\.upsert\(|\.update\(|_save|_set"/, f);
  }
  assert.ok(readdirSync(dir).includes("make-catch-up.ts"));
});
