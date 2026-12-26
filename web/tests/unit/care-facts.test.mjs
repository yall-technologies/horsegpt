// Care questions bring what vet schools say with them, and the second reading takes a rule or a proof nobody wrote out.
import test from "node:test";
import assert from "node:assert/strict";
import { plainTags } from "../../src/features/chat-ai/domain/plain-tags.ts";
import { careTopics } from "../../src/features/chat-ai/domain/care-topics.ts";
import { checkedParts } from "../../src/core/ai/checked-parts.ts";
import { nothingYet } from "../../src/core/ai/written-parts.ts";
import { stillSays, unprovenParents, withoutSaying, withoutWords } from "../../src/core/ai/review-reply.ts";
import { RULES, settings, prompts } from "./chat-check-rules.mjs";

const topics = (question) => careTopics(question, settings.chat_care_topics);

test("a care question brings up its own topic, however it is asked", () => {
  assert.deepEqual(topics("How do I take my horse's pulse?"), ["Taking a horse's pulse"]);
  assert.deepEqual(topics("How should I bring a horse back into work after time off?"), ["Bringing a horse back to work"]);
  assert.deepEqual(topics("How long can a horse safely ride in a trailer before a break?"), ["Hauling a horse"]);
  assert.deepEqual(topics("What is a body condition score for horses?"), ["Horse body condition score"]);
  assert.deepEqual(topics("How often should I deworm my horse?"), ["Deworming a horse"]);
});

test("the words people really use for a haul, a pulse, a thin horse or a layoff bring up the facts too", () => {
  for (const q of ["How long can a horse stay in the trailer?", "How many hours can horses stand on a trailer?", "Can I trailer my horse 20 hours straight?", "How long can horses travel without a break?",
    "How far can I drive my horse in one day?", "How often do I stop when transporting a horse?", "How long can a horse be trailered?", "Shipping my mare 1,200 miles, when do I unload her?"]) assert.deepEqual(topics(q), ["Hauling a horse"], q);
  assert.deepEqual(topics("What are normal horse vital signs?"), ["Taking a horse's pulse"]);
  assert.deepEqual(topics("My horse is skinny, what do I feed him?"), ["Horse body condition score"]);
  assert.deepEqual(topics("When can I ride again after a tendon injury?"), ["Bringing a horse back to work"]);
});

test("colic and heat bring up their facts, a mare in heat and a heat race do not", () => {
  for (const q of ["What are the signs of colic?", "My horse is colicking, what do I do?", "My gelding hasn't pooped since last night", "He keeps rolling, is something wrong?"]) assert.deepEqual(topics(q), ["Colic in a horse"], q);
  for (const q of ["Is it too hot to ride today?", "What heat index is too high for horses?", "How do I cool down my horse?", "My mare stopped sweating", "Signs of heat stroke in horses"]) assert.deepEqual(topics(q), ["Horse in the heat"], q);
  for (const q of ["How long is a mare in heat?", "Who won the second heat?", "Is my horse a hot bleeder?"]) assert.deepEqual(topics(q), [], q);
});

test("a question about something else brings up nothing", () => {
  for (const q of ["Who is the sire of Sample Chico?", "Show me trailers for sale in Texas", "Is there a horse trailer for sale near me?", "What did my horse win last year?", "What does 4D mean in barrel racing?", "What is the NBHA tie rule?"]) assert.deepEqual(topics(q), [], q);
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

/** Runs one answer, its worklist and the asked-for rewrite, and returns what the member sees and what the AI was asked. */
async function checked(question, page, replies) {
  const step = (text, call) => [{ type: "start-step" }, { type: "text-delta", text }, ...(call ? [{ type: "tool-call", toolName: call }, { type: "tool-result", toolName: call, output: page }] : []), { type: "finish-step", finishReason: call ? "tool-calls" : "stop" }];
  const pass = (...parts) => ({ fullStream: (async function* () { yield* parts.flat(); })(), responseMessages: Promise.resolve([{ role: "assistant", content: "said" }]) });
  const [first, ...rest] = replies, passes = [pass(step("", "web_search"), step(first)), ...rest.map((text) => pass(step(text)))], asked = [];
  let screen = "";
  for await (const ev of checkedParts(nothingYet(), RULES, { asked: [{ role: "user", content: "q" }], given: question, lookups: ["web_search"], beside: [], start: (round) => { asked.push(round.messages.at(-1).content); return passes[asked.length - 1]; }, writeNow: () => { throw new Error("not expected"); }, stopped: () => false, hasTime: () => true })) {
    if (ev.type === "step") screen = "";
    if (ev.type === "text") screen += ev.text;
  }
  return { screen, asked };
}

test("a rewrite that took out part of the doubts is shown, less the rest, not the first answer with holes in it", async () => {
  const opening = "Here is what the pages say about the mare and her family.\n", good = "Sample Bay: Brook Vale and Lucky Rose, by Hollow Bug\n", grand = "Brook Vale: Old Dash and Le Fleur\n";
  const draft = `${opening}Sample Bay: Brook Vale, out of Le Fleur, and Lucky Rose, by Hollow Bug\nHollow Bug: Tall Oak and an unknown mare\nThe page lists her as a mare.\n`;
  const list = `Le Fleur is dam of Brook Vale | 101 | "Brook Vale ... Le Fleur"\nTall Oak is sire of Hollow Bug | 101 | "Hollow Bug, sire Tall Oak"\n===\nOK`;
  const { screen, asked } = await checked("Show me the pedigree of Sample Bay", "Sample Bay ( Brook Vale - Lucky Rose, by Hollow Bug ). Lucky Rose is by Hollow Bug out of Tin Duck.", [draft, list, opening + good + grand]);
  assert.equal(asked.length, 3);
  assert.ok(screen.includes(good.trim()) && !screen.includes("Le Fleur") && !screen.includes("Tall Oak"), screen);
});

test("a list item that loses its opening goes whole, and a number the worklist left out is asked about too", async () => {
  const start = "This happens when the horse is pushed past what it can do, or when recovery is short.\n", fit = "- **Saddle fit** – a saddle that does not fit makes a back sore.\n";
  const rest = "- **Recovery** – hard workouts need 2-3 days of easy work. Skipping this means the horse never repairs.\n", ease = "1. Lower the work by 40% for 14 days. Build back slowly.\n", back = "Lost fitness is back in 3-4 weeks.";
  const list = "Hard workouts need 2-3 days of easy work | NOT FOUND\nLost fitness is back in 3-4 weeks | NOT FOUND\n===\nOK";
  const { screen, asked } = await checked("Why does my horse keep getting sore?", "A sore back can come from the saddle.", [start + rest + fit + ease + back, list, start + rest + fit + ease]);
  assert.ok(!screen.includes("Skipping this") && screen.includes("Saddle fit"), screen);
  assert.match(asked[2], /14/);
  assert.ok(screen.endsWith(RULES.notMatched), screen); // 14 is still there, and no page says it
  const vet = "- Give 2 grams at 40 pounds. Call the vet first.";
  assert.equal(withoutSaying(`Yes.\n${vet}`, ["Give 2 grams at 40 pounds"], "", RULES.keepWords), "Yes.\nCall the vet first.");
});

test("a quotation that skips words shows a foal when its pieces follow each other on the page", () => {
  const page = "SAMPLE BAY is a proven producer. She is the dam of a two time winner SAMPLE ECHO si 86, and more. Far below, after a long list of other mares and their many foals and all of their wins, stands SAMPLE DUST.";
  const doubted = (said, words) => unprovenParents([{ said, words }], page, "What foals does Sample Bay have?", RULES);
  assert.deepEqual(doubted("Sample Bay is dam of Sample Echo", '"She is the dam of ... SAMPLE ECHO"'), []);
  assert.equal(doubted("Sample Bay is dam of Sample Dust", '"She is the dam of ... SAMPLE DUST"').length, 1);
  assert.equal(doubted("Sample Bay is dam of Sample Nobody", '"She is the dam of ... SAMPLE NOBODY"').length, 1);
});

test("an answer from saved facts alone is read against them too", async () => {
  const line = "Aim for a score of 5. Most vets aim for 5 or 6.", rounds = [];
  const pass = (text) => ({ fullStream: (async function* () { yield { type: "start-step" }; yield { type: "text-delta", text }; yield { type: "finish-step", finishReason: "stop" }; })(), responseMessages: Promise.resolve([{ role: "assistant", content: text }]) });
  const ask = async (factsGiven) => {
    rounds.length = 0;
    for await (const ev of checkedParts(nothingYet(), RULES, { asked: [{ role: "user", content: "q" }], given: "Aim for 5 to 6 [104]", factsGiven, lookups: [], beside: [], start: (round) => { rounds.push(round); return pass(rounds.length > 1 ? "OK" : line); }, writeNow: () => { throw new Error("not expected"); }, stopped: () => false, hasTime: () => true })) void ev;
    return rounds.length;
  };
  assert.deepEqual([await ask(false), await ask(true)], [1, 2]);
});
