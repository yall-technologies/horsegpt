// Care questions bring what vet schools say with them, and the second reading takes a rule or a proof nobody wrote out.
import test from "node:test";
import assert from "node:assert/strict";
import { careTopics } from "../../src/features/chat-ai/domain/care-topics.ts";
import { unprovenParents, withoutWords } from "../../src/core/ai/review-reply.ts";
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
