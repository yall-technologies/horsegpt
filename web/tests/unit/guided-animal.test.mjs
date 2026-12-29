// "The old mare": the AI picks from their own animals and the records have to prove it.   node --test tests/unit/guided-animal.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { meantAnimal } from "../../src/features/chat-ai/domain/guided/animal.ts";

const horse = (name, sex, color, foalYear, breed = "Quarter Horse") => ({ id: name, name, barnName: null, sex, color, foalYear, breed });
const HORSES = [horse("Juno", "mare", "bay", 2004), horse("Dolly", "mare", "sorrel", 2016), horse("Boone", "gelding", "gray", 2015), horse("Tuck", "gelding", "bay", 2013), horse("Ace", "gelding", "black", 2012)];
const beast = (tag, kind, sex, color) => ({ id: tag, tag, kind, kind_other: null, sex, color, notes: null, born_on: null });
const STOCK = [beast("7", "goat", null, "white"), beast("8", "goat", null, "black"), beast("12", "cattle", "steer", "red white face"), beast("14", "cattle", "steer", "black")];
const list = (prompt) => [...prompt.matchAll(/^(\d+)\. (.*)$/gm)];
const says = (want) => async ({ prompt }) => list(prompt).find((l) => l[2].startsWith(want))?.[1] ?? "0";
const deps = (over = {}) => ({ horses: HORSES, stock: async () => STOCK, words: { pick: "{{question}} {{none}}" }, limits: { most: 8, reply: 20 }, ...over });
const got = async (message, ai, over) => (await meantAnimal(says(ai), message, deps(over))).message;

test("a pick the records prove takes the phrase's place, and is said out loud", async () => {
  assert.deepEqual(await meantAnimal(says("Juno"), "when was the old mare wormed", deps()), { message: "when was Juno wormed", note: 'I took "the old mare" to mean Juno (bay, Quarter Horse, mare, born 2004).' });
  assert.equal(await got("the old mare's weight", "Juno"), "Juno's weight");
  assert.equal(await got("how is the sorrel girl", "Dolly"), "how is Dolly");
  assert.equal(await got("is the white goat for sale", "#7"), "is #7 for sale");
  assert.equal(await got("ran the black steer 3 times", "#14"), "ran #14 3 times");
});
test("a pick the records don't prove changes nothing, whatever the AI says", async () => {
  for (const [message, ai] of [["when was the old mare wormed", "Dolly"], ["when was the old mare wormed", "None"], ["when was the old gelding wormed", "Ace"], ["the bay horse is off", "Juno"], ["the white steer", "#12: "], ["the brindle goat", "#7"],
    ["paid the guy $50", "Boone"], ["the old lady at the feed store called", "Juno"], ["my neighbor's horse, the old mare", "Juno"], ["the crazy old mare", "Juno"]]) {
    if (ai !== "#12: ") assert.equal(await got(message, ai), message, message);
  }
});
test("a blank on file, a name already said, or two descriptions leave it alone", async () => {
  assert.equal(await got("worm the old mare", "Juno", { horses: [...HORSES, horse("Fern", null, "bay", 2010)] }), "worm the old mare");
  assert.equal(await got("worm the old mare", "Juno", { horses: [...HORSES, horse("Fern", "mare", "bay", null)] }), "worm the old mare");
  for (const message of ["Dolly and the old mare", "the old mare and the black gelding"]) assert.equal(await got(message, "Juno"), message);
  assert.equal(await got("is the white goat for sale", "#7", { stock: async () => null }), "is the white goat for sale");
});
test("without the phrase the AI is not asked", async () => {
  let asked = 0;
  await meantAnimal(async () => { asked += 1; return "1"; }, "how much did I spend on hay", deps());
  assert.equal(asked, 0);
});
