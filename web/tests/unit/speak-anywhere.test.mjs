// Which boxes can be spoken, and how heard words join typed ones.
import assert from "node:assert/strict";
import test from "node:test";
import { heardText } from "../../src/core/voice/heard-text.ts";
import { speakable } from "../../src/core/voice/speakable.ts";

const box = (over) => ({ tag: "INPUT", type: "text", inputMode: "", autocomplete: "", locked: false, ownMic: false, ...over });
const heard = (...words) => ({ resultIndex: 0, results: words.map((w) => Object.assign([{ transcript: w }], { isFinal: true })) });

test("word boxes can be spoken", () => {
  assert.ok(speakable(box()));
  assert.ok(speakable(box({ type: "search" })));
  assert.ok(speakable(box({ tag: "TEXTAREA", type: "textarea" })));
});

test("passwords, codes, cards, numbers and locked boxes can't", () => {
  for (const over of [{ type: "password" }, { type: "email" }, { type: "number" }, { type: "checkbox" }, { autocomplete: "one-time-code" }, { autocomplete: "current-password" },
    { autocomplete: "cc-number" }, { inputMode: "numeric" }, { inputMode: "tel" }, { locked: true }, { ownMic: true }]) assert.ok(!speakable(box(over)), JSON.stringify(over));
});

test("typed words stay in front, and the box's limit holds", () => {
  assert.equal(heardText("Lame on the left ", heard("since", " this morning"), -1), "Lame on the left since this morning");
  assert.equal(heardText("", heard("two flakes"), -1), "two flakes");
  assert.equal(heardText("abc", heard("defgh"), 6), "abc de");
});
