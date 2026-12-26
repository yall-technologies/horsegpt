// Where vet schools gave the time, an answer gives no other, and no dose or heat index without a source, whatever the AI wrote.
import test from "node:test";
import assert from "node:assert/strict";
import { heldToFacts, withinFacts } from "../../src/core/ai/within-facts.ts";
import { RULES } from "./chat-check-rules.mjs";

const FACTS = "- Hauling a horse | how often to stop: Stop every three to four hours, for 30 to 60 minutes, and offer water each time. [104]\n- Hauling a horse | longest trip: No more than 18 hours without taking the horse off the trailer. [105]";
const held = (answer, question = "How long can a horse stay in the trailer?") => withinFacts(answer, { facts: FACTS, question, sources: "" }, RULES);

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
  assert.equal(withinFacts("Turn out for 12 hours.", { facts: "- Horse body condition score | the scale: From 1 to 9.", question: "q", sources: "" }, RULES), "Turn out for 12 hours.");
});

test("the member is left with the answer without those hours", async () => {
  const run = async (facts, ...events) => {
    let screen = "";
    for await (const ev of heldToFacts((async function* () { yield* events; })(), () => ({ facts, question: "q", sources: "" }), RULES, [])) screen = ev.type === "step" ? "" : screen + (ev.text ?? "");
    return screen;
  };
  const events = [{ type: "text", text: "draft" }, { type: "step" }, { type: "text", text: "Stop every 4 hours. 24 hours is fine." }, { type: "text", text: "\n\nCheck it." }];
  assert.equal(await run(FACTS, ...events), "Stop every 4 hours.\n\nCheck it.");
  assert.equal(await run("", ...events), "Stop every 4 hours. 24 hours is fine.\n\nCheck it.");
});

const WORK = "- Bringing a horse back to work | before hard work: At least 30 days of flat work. A session can be as short as 20 to 30 minutes. The slow work lasts six to eight weeks. [104]";
const work = (answer, question = "How do I bring my horse back into work?", sources = "") => withinFacts(answer, { facts: WORK, question, sources }, RULES);

test("minutes and days no care fact gives are taken out too", () => {
  for (const bad of ["Trot for 45 minutes on day one.", "Trot 45 min a day.", "Ten days of walking is plenty.", "A 14-day plan works.", "Walk 1 1/2 days.", "Rest 7–10 days."]) assert.equal(work(`Start slowly. ${bad}`), "Start slowly.", bad);
  for (const good of ["Do 30 days of flat work first.", "Keep it to 20-30 minutes.", "That is 42 to 56 days of slow work.", "Turn out for 12 hours."]) assert.equal(work(good), good);
});

test("the same time in another unit stands, the member's own too", () => {
  assert.equal(held("Unload after 1,080 minutes at most. Rest half an hour."), "Unload after 1,080 minutes at most. Rest half an hour.");
  assert.equal(held("Stop for 1 hour, or ½ hour."), "Stop for 1 hour, or ½ hour.");
  assert.equal(work("Plan on about 60 days.", "He had 2 months off, how do I get him back in shape?"), "Plan on about 60 days.");
});

test("a dose in a care answer needs the same amount in something the AI was given", () => {
  const page = JSON.stringify({ text: "Give 1.1 mg/kg once.\nThe paste holds 10 milliliters." });
  for (const bad of ["Give 2 grams of bute.", "Give 2.2 mg/kg.", "Two tablets a day is usual.", "Give 1 mg."]) assert.equal(work(`Start slowly. ${bad}`, undefined, page), "Start slowly.", bad);
  for (const good of ["Give 1.1 mg/kg.", "Give 1.1 milligrams per kilogram.", "The tube is 10 cc.", "Feed 2 pounds."]) assert.equal(work(good, undefined, page), good);
  assert.equal(work("2 g is a lot.", "Vet gave him 2 grams, can he go back to work?"), "2 g is a lot.");
  assert.equal(withinFacts("Give 2 grams.", { facts: "", question: "q", sources: "" }, RULES), "Give 2 grams."); // not a care question: the other checks say so under the answer
});

test("a heat index needs a source that gives it for the heat index, in any answer", () => {
  const sum = JSON.stringify({ text: "Do not ride when temperature plus humidity is over 150. Horses sweat." }), index = JSON.stringify({ text: "Cancel when the heat index is above 104 degrees." });
  const hot = (answer, sources) => withinFacts(answer, { facts: "", question: "Is it too hot to ride?", sources }, RULES);
  for (const bad of ["Don't ride when the heat index exceeds 150.", "A 150 heat index is too much.", "Heat index of 130 to 150: be careful."]) assert.equal(hot(`Ride early. ${bad}`, sum), "Ride early.", bad);
  assert.equal(hot("Don't ride when temperature plus humidity is over 150.", sum), "Don't ride when temperature plus humidity is over 150.");
  assert.equal(hot("When the heat index is high, stop for 10 minutes.", sum), "When the heat index is high, stop for 10 minutes.");
  assert.equal(hot("Stop at a heat index of 104.", index), "Stop at a heat index of 104.");
});

test("when to call the vet stays, and says so when its amount has no source", () => {
  const vet = "Call the vet if the heat index is over 150 and he stops sweating.";
  assert.equal(withinFacts(vet, { facts: "", question: "q", sources: "" }, RULES), `${vet}\n\n${RULES.notMatched}`);
});

test("a warning is never taken out for its number", () => {
  for (const vet of ["If your horse won't eat or has a fever within 72 hours after a long haul, get a vet out right away.", "A horse that has not passed manure in 12 hours needs a vet now.", "12 hours without manure is not fine: that is an emergency."])
    assert.equal(held(`Stop every 4 hours. ${vet}`), `Stop every 4 hours. ${vet}\n\n${RULES.notMatched}`, vet);
  const colic = "Colic signs that last over 1 hour are an emergency."; // the facts' 60 minutes is that same hour
  assert.equal(held(colic), colic);
  for (const calm of ["Vets say 24 hours is fine.", "Your vet will tell you 24 hours is safe."]) assert.equal(held(`Stop every 4 hours. ${calm}`), "Stop every 4 hours.", calm);
});
