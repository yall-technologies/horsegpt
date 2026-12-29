// Picking and copying, with good and bad pretend AIs. A pretend AI proves the code only.
import test from "node:test";
import assert from "node:assert/strict";
import { copyOut, pick } from "../../src/features/chat-ai/domain/guided/pieces/index.ts";

const WORDS = { pick: "Pick the line that answers: {{question}}. Else {{none}}.", copy: "Copy {{what}} or say {{none}}.", none: "NONE" };
const LIMITS = { most: 5, reply: 40 };
const CHOICES = [{ id: "worm", text: "When was Dusty last wormed?" }, { id: "shoe", text: "When was Dusty last shod?" }, { id: "vet", text: "When did the vet last see Dusty?" }];
const NONE = "none of these";
const lines = (prompt) => [...prompt.matchAll(/^(\d+)\. (.*)$/gm)].map((m) => ({ n: m[1], text: m[2] }));
/** A pretend AI, with a record of every ask. */
const ai = (answer) => {
  const asks = [];
  const say = async (ask) => { asks.push(ask); return answer(lines(ask.prompt), asks.length, ask); };
  return { say, asks };
};
const smart = (want, dress = (n) => n) => ai((list) => dress((list.find((l) => l.text.includes(want)) ?? list.find((l) => l.text === NONE)).n));
const ask = (say, choices = CHOICES, limits = LIMITS) => pick(say, { message: "when did the farrier come", question: "Which question is it?", choices, none: NONE }, WORDS, limits);

test("an AI that reads agrees with itself", async () => {
  for (const dress of [(n) => n, (n) => `${n}.`, (n) => `**${n}**`, (n) => `Number ${n}`, (n) => `${n} - farrier`, (n) => `<think>1 or 2? 3.</think>${n}`, (n) => `hmm 4</think> ${n}`]) {
    const bot = smart("shod", dress);
    assert.deepEqual(await ask(bot.say), { id: "shoe" }, dress("N"));
    assert.equal(bot.asks.length, 2);
    assert.notEqual(lines(bot.asks[0].prompt)[0].text, lines(bot.asks[1].prompt)[0].text);
    assert.equal(lines(bot.asks[0].prompt).at(-1).text, NONE);
  }
  assert.equal(await ask(smart("saddle").say), "none");
});

test("bad AIs never get a choice through", async () => {
  const bad = ["1", "2", "3", "4", "0", "", "farrier", "1 or 2", "not 2", "2.5", "-2", "Sure! Line 2 of 3.", "<think>2", "2nd"];
  for (const reply of bad) for (const choices of [CHOICES, CHOICES.slice(0, 2), CHOICES.slice(0, 1)]) {
    assert.equal(await ask(ai(() => reply).say, choices), "unsure", `${JSON.stringify(reply)} with ${choices.length}`);
  }
});

test("an AI that picks by place gets nothing through", async () => {
  for (const choices of [CHOICES, CHOICES.slice(0, 2), CHOICES.slice(0, 1)]) {
    assert.notEqual(typeof (await ask(ai((list) => list[0].n).say, choices)), "object", String(choices.length));
  }
});

test("a third ask breaks a tie or one missing vote", async () => {
  const shod = (list) => list.find((l) => l.text.includes("shod")).n;
  const late = ai((list, turn) => (turn === 1 ? "no idea" : shod(list)));
  assert.deepEqual(await ask(late.say), { id: "shoe" });
  assert.equal(late.asks.length, 3);
  assert.deepEqual(lines(late.asks[2].prompt).map((l) => l.text), [CHOICES[1].text, NONE]);
  const torn = ai((list, turn) => (turn === 1 ? list[0].n : shod(list)));
  assert.deepEqual(await ask(torn.say), { id: "shoe" });
  assert.equal(await ask(ai((list, turn) => (turn === 1 ? list[0].n : turn === 2 ? shod(list) : list.at(-1).n)).say), "unsure");
});

test("the choices are limited, and a broken AI is not hidden", async () => {
  await assert.rejects(ask(smart("shod").say, CHOICES, { most: 2, reply: 40 }), /3 choices/);
  await assert.rejects(ask(async () => { throw new Error("asleep"); }), /asleep/);
  const bot = smart("shod");
  assert.equal(await ask(bot.say, []), "none");
  assert.equal(bot.asks.length, 0);
  const one = smart("shod");
  assert.deepEqual(await ask(one.say, [CHOICES[1]]), { id: "shoe" });
  assert.equal(one.asks[0].most, 40);
  assert.equal(one.asks[0].system, "Pick the line that answers: Which question is it?. Else none of these.");
});

const copy = (say, message, extra = {}) => copyOut(say, { message, what: ["the vet's name", "who the vet was"], ...extra }, WORDS, { reply: 40 });
const says = (...replies) => ai((_, turn) => replies[turn - 1] ?? replies[0]);

test("copied words are the member's own", async () => {
  const message = "Saw Dr. José O’Neil, for Dusty's teeth on 11/3 and paid $1,200";
  for (const reply of ["jose o'neil", '"Jose O\'Neil."', "“José O’Neil”", "<think>x</think> Jose O'Neil!"]) {
    const got = await copy(says(reply).say, message);
    assert.equal(got.text, "José O’Neil", reply);
    assert.equal(message.slice(got.from, got.to), got.text);
  }
  const bot = says("teeth");
  await copy(bot.say, message);
  assert.equal(bot.asks.length, 2);
  assert.notEqual(bot.asks[0].system, bot.asks[1].system);
});

test("words that aren't there, parts of words and disagreement give nothing", async () => {
  const message = "Saw Dr. Oakes for Dusty's teeth on 11/3 and paid $1,200 to Mary-Jane";
  for (const reply of ["Dr. Smith", "Oak", "Dusty", "3", "200", "Mary", "Jane", "NONE", "none.", "", "1", "The vet was Dr. Oakes", "teeth Dusty's", message]) {
    assert.equal(await copy(says(reply).say, message), null, reply);
  }
  assert.equal(await copy(says("Oakes", "teeth").say, message), null);
  assert.equal(await copy(says("Oakes", "NONE").say, message), null);
  assert.equal((await copy(says(message).say, message, { allowWhole: true })).from, 0);
  await assert.rejects(copy(async () => { throw new Error("asleep"); }, message), /asleep/);
});
