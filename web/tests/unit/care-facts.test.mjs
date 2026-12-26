// Care questions bring what vet schools say with them, and the second reading takes a rule or a proof nobody wrote out.
import test from "node:test";
import assert from "node:assert/strict";
import { plainTags } from "../../src/features/chat-ai/domain/plain-tags.ts";
import { careTopics } from "../../src/features/chat-ai/domain/care-topics.ts";
import { checkedParts } from "../../src/core/ai/checked-parts.ts";
import { nothingYet } from "../../src/core/ai/written-parts.ts";
import { stillSays, unprovenParents, withoutWords } from "../../src/core/ai/review-reply.ts";
import { RULES, settings, prompts } from "./chat-check-rules.mjs";

const topics = (question) => careTopics(question, settings.chat_care_topics);

test("a care question brings up its own topic, however it is asked", () => {
  assert.deepEqual(topics("How do I take my horse's pulse?"), ["Taking a horse's pulse"]);
  assert.deepEqual(topics("How should I bring a horse back into work after time off?"), ["Bringing a horse back to work"]);
  assert.deepEqual(topics("How long can a horse safely ride in a trailer before a break?"), ["Hauling a horse"]);
  assert.deepEqual(topics("What is a body condition score for horses?"), ["Horse body condition score"]);
  assert.deepEqual(topics("How often should I deworm my horse?"), ["Deworming a horse"]);
});

test("a question about something else brings up nothing", () => {
  for (const q of ["Who is the sire of Sample Chico?", "Show me trailers for sale in Texas", "What does 4D mean in barrel racing?", "What is the NBHA tie rule?"]) assert.deepEqual(topics(q), [], q);
});

test("Admin's list may be empty or half written", () => {
  assert.deepEqual(careTopics("How do I take a pulse?", ""), []);
  assert.deepEqual(careTopics("How do I take a pulse?", "Pulse\n= pulse\nPulse ="), []);
});

test("the instruction has a place for the facts", () => assert.match(prompts["chat.care_facts"], /\{\{facts\}\}/));

const PAGE = "Sample Bug. Foals: Sample Chilly, Sample Luck. Sample Bay is out of Sample Bug, the dam of Sample Chilly, Sample Luck and Sample Bay.";
const asked = "What horses are out of Sample Bay?";
const line = (said, words) => ({ said, words });

test("a quotation about a foal that no page holds proves nothing", () => {
  const said = "Sample Chilly is out of Sample Bay";
  assert.deepEqual(unprovenParents([line(said, '"She is also the dam of Sample Chilly"')], PAGE, asked, RULES), [said]);
});

test("a true quotation still counts, with words left out or a source number in it", () => {
  const said = "Sample Bay is out of Sample Bug";
  assert.deepEqual(unprovenParents([line(said, "Sample Bay is out of Sample Bug")], PAGE, asked, RULES), []);
  assert.deepEqual(unprovenParents([line(said, "Sample Bay ... out of Sample Bug, the dam of [17]")], PAGE, asked, RULES), []);
});

test("a rule the AI found no words for is taken out, plain advice stays", () => {
  const none = (said) => ({ said, words: null, notFound: true });
  assert.deepEqual(withoutWords([none("most districts say tiedowns are not allowed"), none("keep clean water in front of them"), none("a vet must see it")], RULES), ["most districts say tiedowns are not allowed"]);
});

test("a button's code name in brackets is never shown, a blank in a letter is", () => {
  assert.equal(plainTags("Look on the Profiles page [open_feature: profiles] for trainers [104]."), "Look on the Profiles page for trainers [104].");
  assert.equal(plainTags("Dear [first_name], see [the_list: all](/horses)."), "Dear [first_name], see [the_list: all](/horses).");
});

test("a short name inside a longer one is not that horse", () => {
  const said = "Sample is sire of Sample Bug", asked = "Show me the pedigree of Sample Bay.";
  assert.ok(!stillSays("Sample Bay: Brook Bay and Lucky Sample, by Sample Bug", said, asked));
  assert.ok(stillSays("Sample Bug: Sample (TB)", said, asked) && stillSays("Sample Bug is by Sample.", said, asked));
});

test("a rewrite that took out part of the doubts is shown, less the rest, not the first answer with holes in it", async () => {
  const PAGE = "Sample Bay ( Brook Vale - Lucky Rose, by Hollow Bug ). Lucky Rose is by Hollow Bug out of Tin Duck.";
  const step = (text, call) => [{ type: "start-step" }, { type: "text-delta", text }, ...(call ? [{ type: "tool-call", toolName: call }, { type: "tool-result", toolName: call, output: PAGE }] : []), { type: "finish-step", finishReason: call ? "tool-calls" : "stop" }];
  const pass = (...parts) => ({ fullStream: (async function* () { yield* parts.flat(); })(), responseMessages: Promise.resolve([{ role: "assistant", content: "said" }]) });
  const opening = "Here is what the pages say about the mare and her family.\n", good = "Sample Bay: Brook Vale and Lucky Rose, by Hollow Bug\n", grand = "Brook Vale: Old Dash and Le Fleur\n", madeUp = "Hollow Bug: Tall Oak and an unknown mare\n";
  const list = `Le Fleur is dam of Brook Vale | 101 | "Brook Vale ... Le Fleur"\nTall Oak is sire of Hollow Bug | 101 | "Hollow Bug, sire Tall Oak"\n===\nOK`;
  const replies = [pass(step("", "web_search"), step(`${opening}Sample Bay: Brook Vale, out of Le Fleur, and Lucky Rose, by Hollow Bug\n${madeUp}The page lists her as a mare.\n`)), pass(step(list)), pass(step(opening + good + grand))];
  let screen = "", n = 0;
  for await (const ev of checkedParts(nothingYet(), RULES, { asked: [{ role: "user", content: "q" }], given: "Show me the pedigree of Sample Bay", lookups: ["web_search"], beside: [], start: () => replies[n++], writeNow: () => { throw new Error("not expected"); }, stopped: () => false, hasTime: () => true })) {
    if (ev.type === "step") screen = "";
    if (ev.type === "text") screen += ev.text;
  }
  assert.equal(n, 3);
  assert.ok(screen.includes(good.trim()) && !screen.includes("Le Fleur") && !screen.includes("Tall Oak"), screen);
});
