// The times saved with every chat answer: what counts as the first word, one AI call, and time spent on lookups.
import test from "node:test";
import assert from "node:assert/strict";
import { AnswerClock } from "../../src/features/chat-ai/domain/answer-clock.ts";

const at = () => { let t = 1000; const clock = new AnswerClock(() => t); return { clock, wait: (ms) => { t += ms; } }; };

test("the first word is the first one that stays: words cleared by a later AI call don't count", () => {
  const { clock, wait } = at();
  wait(50); clock.sent(); wait(50); clock.asking(); clock.step();
  wait(400); clock.words(); clock.lookup(); wait(300); clock.lookedUp();
  clock.step(); wait(200); clock.words(); wait(100); clock.words(); clock.ended();
  assert.deepEqual(clock.times(), { totalMs: 1100, firstWordMs: 1000, firstSignMs: 50, beforeAiMs: 100, lookupMs: 300, aiSteps: 2, lookups: 1 });
});

test("lookups that run at the same time count once, and one that never came back ends with its AI call", () => {
  const { clock, wait } = at();
  clock.asking(); clock.step();
  clock.lookup(); wait(100); clock.lookup(); wait(100); clock.lookedUp(); wait(100); clock.lookedUp();
  assert.equal(clock.times().lookupMs, 300);
  clock.lookup(); clock.lookup(); wait(40); clock.step(); wait(500); clock.words(); clock.ended();
  assert.equal(clock.times().lookupMs, 340);
  assert.equal(clock.times().lookups, 4);
});

test("a last step that only cleared the screen is not an AI call, and no word means no first word", () => {
  const { clock } = at();
  clock.asking(); clock.step(); clock.lookup(); clock.lookedUp(); clock.step(); clock.ended();
  assert.equal(clock.times().aiSteps, 1);
  assert.equal(clock.times().firstWordMs, null);
});

test("an answer that wasn't streamed keeps its number of AI calls", () => {
  const { clock } = at();
  clock.asking(); clock.whole(3, 2); clock.ended();
  assert.deepEqual([clock.times().aiSteps, clock.times().lookups, clock.times().firstWordMs], [3, 2, null]);
});
