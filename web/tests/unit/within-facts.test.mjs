// Where vet schools gave the time, an answer gives no other, and no dose or heat index without a source, whatever the AI wrote.
import test from "node:test";
import assert from "node:assert/strict";
import { heldToFacts, withinFacts } from "../../src/core/ai/within-facts.ts";
import { RULES, careFacts } from "./chat-check-rules.mjs";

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

// The two lines that could have hurt a horse in the 100-question run of Dec 26, against the facts as the change file saves them.
const [COLIC_NOW, HEAT_NOW] = RULES.careRightAway.split("\n").map((row) => row.slice(row.indexOf("=") + 1).trim());
const colic = (answer, question = "What do I do when my horse colics?", sources = "") => withinFacts(answer, { facts: careFacts("Colic in a horse"), question, sources }, RULES);
const heat = (answer, question = "Is it too hot to ride?", sources = "") => withinFacts(answer, { facts: careFacts("Horse in the heat"), question, sources }, RULES);

test("no answer on colic tells a member to walk a set time before the vet is called", () => {
  const list = "Call the vet right away if your horse:\n- keeps rolling\n- does not improve after 30 minutes of walking\n- passes no manure";
  assert.equal(colic(list), `Call the vet right away if your horse:\n- keeps rolling\n- passes no manure\n\n${COLIC_NOW}`);
  const page = JSON.stringify({ text: "Walk for 30 minutes. If there is no change, call." });
  for (const bad of ["Walk him for 30 minutes first.", "Wait an hour or 2 hours to see if it passes.", "Give it half an hour.", "Walk him for an hour.", "Wait a couple of hours.", "See how he is after a day.", "Watch him for 1 day."]) assert.equal(colic(`Take the feed away. ${bad}`, undefined, page), `Take the feed away.\n\n${COLIC_NOW}`, bad);
  assert.equal(colic("Walk him for 30 minutes first."), COLIC_NOW);
});

test("a colic warning with a time stays, with the line to call right away beside it", () => {
  const vet = "Call the vet if he is no better after 30 minutes of walking.";
  assert.equal(colic(`- ${vet} Take the feed away.\n- Keep calm.`), `- ${vet} ${COLIC_NOW} Take the feed away.\n- Keep calm.`);
  const signs = "Colic that lasts over 3 hours is an emergency.";
  assert.equal(colic(`${signs}\n\n${vet}`), `${signs} ${COLIC_NOW}\n\n${vet}\n\n${RULES.notMatched}`); // the line is given once
  const row = "| Call the vet | after 30 minutes |";
  assert.equal(colic(row), `${row}\n\n${COLIC_NOW}`);
});

test("a colic answer that keeps to the facts is left alone, the member's own time too", () => {
  for (const good of ["Haul him in at 50 miles an hour.", "Check on him twice a day.", "Call the vet as soon as you notice it. Take the feed away.", "Change feed over 10 to 14 days.", "A pulse over 45 to 50 beats a minute is a sign."]) assert.equal(colic(good), good);
  assert.equal(colic("After 2 hours of colic, call the vet now.", "My horse has been colicking for 2 hours"), "After 2 hours of colic, call the vet now.");
});

test("a heat answer gives temperature plus humidity, never a heat index, even when a page calls the sum one", () => {
  const page = JSON.stringify({ text: "Do not ride when the heat index is greater than 150." });
  assert.equal(heat("Ride early. Don't ride when the heat index exceeds 150.", undefined, page), `Ride early.\n\n${HEAT_NOW}`);
  const good = "Don't ride when the temperature plus the humidity is over 150.";
  assert.equal(heat(good, undefined, page), good);
  const vet = "It is dangerous when the heat index is over 150.";
  assert.equal(heat(vet, undefined, page), `${vet} ${HEAT_NOW}\n\n${RULES.notMatched}`);
  assert.equal(heat("Call a vet if he is still hot after 45 minutes."), `Call a vet if he is still hot after 45 minutes. ${HEAT_NOW}`);
});

test("the facts themselves and the lines for the member pass their own guard", () => {
  for (const topic of ["Colic in a horse", "Horse in the heat"]) { const facts = careFacts(topic); assert.ok(facts.split("\n").length > 7); assert.equal(withinFacts(facts, { facts, question: "q", sources: "" }, RULES), facts); }
  assert.equal(colic(COLIC_NOW), COLIC_NOW);
  assert.equal(heat(HEAT_NOW), HEAT_NOW);
});

test("on colic no sentence calls waiting fine, not even one that names the vet", () => {
  for (const calm of ["It is fine to wait 2 hours before you call the vet.", "You don't need to call the vet unless it lasts 6 hours.", "There is no need to call the vet in the first 3 hours.", "He doesn't need a vet unless it goes on for 4 hours, so don't worry.",
    "You can wait 2 hours before you call the vet.", "Wait 2 hours before you call the vet.", "It's not necessary to call the vet for 6 hours.", "You needn't call the vet for 6 hours.", "You do not have to call the vet for 4 hours.", "It's all right to wait 2 hours, then call the vet.",
    "Hold off calling the vet for 2 hours.", "There's no rush to call the vet in the first 3 hours.", "There is no reason to call the vet for 4 hours."])
    assert.equal(colic(`Take the feed away. ${calm}`), `Take the feed away.\n\n${COLIC_NOW}`, calm);
  for (const worry of ["If he is not fine in 1 hour, call the vet.", "Don't wait 2 hours to call the vet."]) assert.equal(colic(worry), `${worry} ${COLIC_NOW}`);
});

test("half hours are read however they are written", () => {
  for (const bad of ["Walk him for a half hour.", "Walk him for half an hour.", "Walk him a half-hour.", "Walk him for an hour and a half.", "Walk him two and a half hours.", "Walk him for a quarter of an hour.", "Walk him three quarters of an hour.",
    "Walk him for half-an-hour.", "Walk him for an hour-and-a-half.", "Walk him two-and-a-half hours.", "Walk him for a quarter-of-an-hour.", "Walk him three-quarters of an hour."]) assert.equal(colic(bad), COLIC_NOW, bad);
  assert.equal(held("Rest a half hour. Stop every 3 and a half hours."), "Rest a half hour.");
  assert.equal(held("Rest half-an-hour. Stop every 3-and-a-half hours."), "Rest half-an-hour.");
  assert.equal(withinFacts("Ride 90 minutes.", { facts: "- Topic | time: An hour and a half.", question: "q", sources: "" }, RULES), "Ride 90 minutes.");
});

test("a sentence with a semicolon goes whole", () => {
  assert.equal(held("Offer water. Never haul more than 12 hours without rest; it can cause pneumonia."), "Offer water.");
});
