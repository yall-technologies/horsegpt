// Where vet schools gave the hours, an answer gives no others, whatever the AI wrote.
import test from "node:test";
import assert from "node:assert/strict";
import { heldToFacts, withinFacts } from "../../src/core/ai/within-facts.ts";
import { RULES } from "./chat-check-rules.mjs";

const FACTS = "- Hauling a horse | how often to stop: Stop every three to four hours, for 30 to 60 minutes, and offer water each time. [104]\n- Hauling a horse | longest trip: No more than 18 hours without taking the horse off the trailer. [105]";
const held = (answer, question = "How long can a horse stay in the trailer?") => withinFacts(answer, FACTS, question, RULES);

test("hours no care fact gives are taken out, in digits, in words, in a range and with a hyphen", () => {
  const good = "Stop every 3 to 4 hours and offer water [104].";
  for (const bad of ["Most horses are fine for up to 24 hours [106].", "Some go twenty-four hours.", "Hauls of 20-24 hours are common.", "A 24-hour haul is safe.", "Up to 24 hrs is fine.", "Between 18 and 24 hours is fine.", "Vets say 24 hours is fine."]) {
    assert.equal(held(`${good} ${bad}`), good, bad);
    assert.equal(held(`${good}\n\n- ${bad}\n- Unload on grass.`), `${good}\n\n- Unload on grass.`, bad);
    assert.equal(held(bad), "", bad);
  }
});

test("the facts' own hours stay, however they are written", () => {
  for (const good of ["Stop every three to four hours [104].", "Stop every 3-4 hours.", "Never more than eighteen hours without unloading.", "Rest 30 to 60 minutes. Offer 5 gallons."]) assert.equal(held(good), good);
});

test("the member's own number may be named, and when to call the vet always stays", () => {
  assert.equal(held("No. 20 hours straight is too long.", "Can I trailer my horse 20 hours straight?"), "No. 20 hours straight is too long.");
  const vet = "Call the vet if your horse has not eaten for 12 hours.";
  assert.equal(held(vet), vet);
});

test("facts without hours hold an answer to nothing", () => {
  assert.equal(withinFacts("Turn out for 12 hours.", "- Horse body condition score | the scale: From 1 to 9.", "q", RULES), "Turn out for 12 hours.");
});

test("the member is left with the answer without those hours", async () => {
  const run = async (facts, ...events) => {
    let screen = "";
    for await (const ev of heldToFacts((async function* () { yield* events; })(), facts, "q", RULES, [])) screen = ev.type === "step" ? "" : screen + (ev.text ?? "");
    return screen;
  };
  const events = [{ type: "text", text: "draft" }, { type: "step" }, { type: "text", text: "Stop every 4 hours. 24 hours is fine." }, { type: "text", text: "\n\nCheck it." }];
  assert.equal(await run(FACTS, ...events), "Stop every 4 hours.\n\nCheck it.");
  assert.equal(await run("", ...events), "Stop every 4 hours. 24 hours is fine.\n\nCheck it.");
});
