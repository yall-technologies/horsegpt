// Every name and number in an answer is compared with what the AI was given, and one that isn't there is put right.
import { test } from "node:test";
import assert from "node:assert/strict";
import { unsupported as compare } from "../../src/core/ai/unsupported.ts";
import { checkedParts } from "../../src/core/ai/checked-parts.ts";
import { reviewReply, shown, unprovenParents, withoutWords } from "../../src/core/ai/review-reply.ts";
import { numberInWords } from "../../src/core/ai/number-in-words.ts";
import { isSmallTalk } from "../../src/features/chat-ai/domain/small-talk.ts";
import { nothingYet } from "../../src/core/ai/written-parts.ts";
import { RULES, settings } from "./chat-check-rules.mjs";

const NOT_MATCHED = `\n\n${RULES.notMatched}`, NOT_CHECKED = `\n\n${RULES.notChecked}`, NOT_READ = `\n\n${RULES.notRead}`;
const unsupported = (answer, given) => compare(answer, given, RULES);
const GIVEN = JSON.stringify({ text: "SAMPLE DUSTY ECHO, foaled 2016.\nSample High Grove is the sire. Dam: Sample Cee Bee's Girl. Earned $109,702.50" });

test("names and numbers that were given pass, however they are written", () => {
  for (const said of ["**Sample Dusty Echo** (2016) is by Sample High Grove.", "Is Sample High Grove's foal out of Sample Cee Bees Girl?", "It earned $109,702.50, about $110k.", "## Three Big Made Up Words\nFeed 2 meals.\n<<follow-ups>> Who is Nobody Special?", "See [Sample High Grove](https://x.example/Some-Page/1999) [1, 22]."])
    assert.deepEqual(unsupported(said, GIVEN), [], said);
});

test("a made-up parent, amount, year or time is found, one-word names too", () => {
  assert.deepEqual(unsupported("Sire: **Chico**. Dam: **Sample Missy Baba** (1947).", GIVEN), ["Sample Missy Baba", "Chico", "1947"]);
  assert.deepEqual(unsupported("Rest 24 to 48 hours. It won $29,560.", GIVEN), ["24", "48", "$29,560"]);
});

test("a share worked out from the given numbers stands; our own source numbers prove nothing", () => {
  const sums = JSON.stringify({ low: 16.5, high: 27.5, weight: 1100, source: 106 });
  assert.deepEqual(unsupported("About 22 pounds, so between 1.5% and 2.5% of 1,100 pounds.", sums), []);
  assert.deepEqual(unsupported("Between 1.5 and 3.7% of it. Feed 106 pounds.", sums), ["3.7", "106"]);
});

test("labels, sentence starts and plain descriptions are not names", () => {
  for (const said of ["**Paternal Sire:** Sample High Grove", "**What Happens to Positions**\nThey move.", "According to the Sample High Grove page", "She is a Palomino Quarter Horse and a Futurity Reserve Champion.", "Other Notable Foals are few."]) assert.deepEqual(unsupported(said, GIVEN), [], said);
  assert.deepEqual(unsupported("He is a World Champion by Sample Wet Paint.", GIVEN), ["Sample Wet Paint"]);
});

test("pages that run words together or say it longer still count", () => {
  const page = JSON.stringify({ source: 106, text: "SireSample Casey's Poco DamSample Lady Diane. Sample Ledoux2014 stallion. Hall of Famer and all-time leading sire Sample Down Dash. Eastern and Western equine encephalomyelitis. NBHA Australia. 1.5% of 100" });
  assert.deepEqual(unsupported("By Sample Casey's Poco out of Sample Lady Diane. Sample Ledoux ran. Hall of Famer Sample Down Dash. Eastern Equine Encephalitis. The NBHA of Australia. That is 0.015 of it (source 106).", page), []);
  assert.deepEqual(unsupported("It is out of Sample Missy Baba.", page), ["Sample Missy Baba"]);
});

test("a questions line in the middle hides nothing", () => {
  assert.deepEqual(unsupported("Yes.\n<<follow-ups>> Who is Nobody Special?\nIt is out of Sample Missy Baba.", GIVEN), ["Sample Missy Baba"]);
});

const plainPage = (text) => JSON.stringify({ text });
const step = (text, call) => [{ type: "start-step" }, { type: "text-delta", text }, ...(call ? [{ type: "tool-call", toolName: call }, { type: "tool-result", toolName: call, output: GIVEN }] : []), { type: "finish-step", finishReason: call ? "tool-calls" : "stop" }];
const pass = (...parts) => ({ fullStream: (async function* () { for (const p of parts.flat()) { if (p instanceof Error) throw p; yield p; } })(), responseMessages: Promise.resolve([{ role: "assistant", content: "said" }]) });

async function run(passes, hasTime = true, sourced = undefined, lookUp = undefined, rules = RULES) {
  const rounds = [], so = nothingYet();
  let screen = "";
  for await (const ev of checkedParts(so, rules, { asked: [{ role: "user", content: "q" }], given: "q", lookups: ["web_search"], beside: ["open_feature"], sourced, lookUp, start: (r) => { rounds.push(r); return passes[rounds.length - 1]; }, writeNow: () => { throw new Error("not expected"); }, stopped: () => false, hasTime: () => hasTime })) {
    if (ev.type === "step") screen = "";
    if (ev.type === "text") screen += ev.text;
  }
  return { screen, rounds: rounds.map((r) => ({ tools: r.tools, think: r.think, last: r.messages.at(-1).content, roles: r.messages.map((m) => m.role).join() })), cut: so.cut };
}
const GOOD = "It is by Sample High Grove.", BAD = "It is by Sample High Grove, out of Sample Missy Baba.";

const OK = () => pass(step("OK"));

test("an answer that rests on lookups is read again; OK keeps it", async () => {
  const r = await run([pass(step("", "web_search"), step(GOOD)), OK()]);
  assert.deepEqual([r.screen, r.rounds.length, r.rounds[1].tools], [GOOD, 2, false]);
  assert.match(r.rounds[1].last, /exact horse/);
  assert.equal(r.rounds[1].roles, "user,assistant,user");
});

test("a made-up name is named to the AI, and the corrected answer takes its place", async () => {
  const r = await run([pass(step("", "web_search"), step(BAD)), pass(step(GOOD))]);
  assert.equal(r.screen, GOOD);
  assert.match(r.rounds[1].last, /Sample Missy Baba/);
});

test("a remark about the answer never replaces it", async () => {
  const long = `${GOOD} `.repeat(5).trim();
  assert.equal((await run([pass(step("", "web_search"), step(long)), pass(step("All of it holds."))])).screen, long);
});

test("a correction with a new made-up name says so", async () => {
  const list = "sire: Sample High Grove | 104 | is the sire\n===\n";
  assert.equal((await run([pass(step("", "web_search"), step(GOOD)), pass(step(list + BAD))])).screen, BAD + NOT_MATCHED);
});

test("a correction that shows no words from a source is used only when it takes something unmatched out", async () => {
  assert.equal((await run([pass(step("", "web_search"), step(GOOD)), pass(step(BAD))])).screen, GOOD);
  assert.equal((await run([pass(step("", "web_search"), step(BAD)), pass(step(GOOD))])).screen, GOOD);
  assert.equal((await run([pass(step("", "web_search"), step(BAD)), pass(step(`${BAD} It ran well.`))])).screen, BAD + NOT_MATCHED);
});

test("an answer from memory alone has to look it up, then is read again", async () => {
  const real = (text) => text.includes("[104]"), cited = `${GOOD} [104]`, list = "Martingales, blinkers and ear plugs are banned.";
  for (const said of [list, `${list} [199]`]) {
    const r = await run([pass(step(said)), pass(step("", "web_search"), step(cited)), OK()], true, real);
    assert.deepEqual([r.screen, r.rounds.map((x) => x.tools)], [cited, [true, true, false]]);
    assert.equal(r.rounds[2].roles, "user,assistant,user,assistant,user");
  }
  for (const fine of [pass(step(`${list} [104]`)), pass(step(list, "open_feature"), step("Tap it."))]) assert.equal((await run([fine], true, real)).rounds.length, 1);
});

test("a promise to look it up is not an answer, even after a lookup", async () => {
  const r = await run([pass(step("", "web_search"), step("I'll look this up for you.")), pass(step("", "web_search"), step(GOOD)), OK()]);
  assert.deepEqual([r.screen, r.rounds[1].tools], [GOOD, true]);
});

test("no time left, or a second try that fails, keeps the answer and says it was not read again", async () => {
  assert.equal((await run([pass(step("", "web_search"), step(BAD))], false)).screen, BAD + NOT_READ);
  assert.equal((await run([pass(step("", "web_search"), step(GOOD))], false)).screen, GOOD + NOT_READ);
  const broken = () => pass({ type: "start-step" }, { type: "text-delta", text: "Half" }, new Error("busy"));
  const r = await run([pass(step("", "web_search"), step(BAD)), broken()]);
  assert.deepEqual([r.screen, r.cut], [BAD + NOT_READ, false]);
  assert.equal((await run([pass(step("", "web_search"), step(GOOD)), broken()])).screen, GOOD + NOT_READ);
});

test("told to look it up, an AI that writes from memory again gets the software's own search, and what still has no source says so", async () => {
  const real = (text) => text.includes("[104]"), memory = "Flu is a core vaccine.", list = "Rabies is a core vaccine [104].";
  const found = JSON.stringify({ text: "Core vaccines: rabies", source: 104 });
  const r = await run([pass(step(memory)), pass(step(list)), OK()], true, real, async () => found);
  assert.equal(r.screen, list);
  assert.match(r.rounds[1].last, /<looked_up>\n.*Core vaccines: rabies/);
  assert.equal((await run([pass(step(memory)), pass(step(memory)), OK()], true, real, async () => found)).screen, memory + NOT_CHECKED);
  assert.equal((await run([pass(step(memory)), pass(step(memory))], true, real, async () => { throw new Error("down"); })).screen, memory + NOT_CHECKED);
  assert.equal((await run([pass(step(memory))], false, real)).screen, memory + NOT_CHECKED);
});

test("the review has to copy its source: the worklist is never shown, and a statement without one is said", async () => {
  const list = "sire: Sample High Grove | 104 | is the sire\n";
  const asked = (reply) => run([pass(step("", "web_search"), step(GOOD)), pass(step(reply))]);
  assert.equal((await asked(`${list}===\nOK`)).screen, GOOD);
  assert.equal((await asked(`${list}I can't say what your state requires | NOT FOUND\n===\nOK`)).screen, GOOD);
  assert.equal((await asked(`${list}===\nOK\n\nHere's the corrected answer:\n\nIt is by Sample High Grove, foaled 2016.`)).screen, "It is by Sample High Grove, foaled 2016.");
  assert.equal((await asked(`${list}===\nIt is by Sample High Grove, foaled 2016.`)).screen, "It is by Sample High Grove, foaled 2016.");
  assert.deepEqual(reviewReply(`${list}dam: X | NOT FOUND`, GOOD, RULES), { better: null, lines: [] });
  assert.deepEqual(reviewReply(`${list}dam: X | NOT FOUND\n===\n${GOOD}`, GOOD, RULES), { better: GOOD, lines: [{ said: "sire: Sample High Grove", words: "is the sire", notFound: false }, { said: "dam: X", words: null, notFound: true }] });
});

test("thanks and hello need no source; a question does", () => {
  for (const said of ["Thanks!", "good morning", "ok great"]) assert.ok(isSmallTalk(said, settings.chat_small_talk_words, settings.chat_small_talk_letters), said);
  for (const said of ["Hi, can I give bute daily?", "What shots does my horse need"]) assert.ok(!isSmallTalk(said, settings.chat_small_talk_words, settings.chat_small_talk_letters), said);
});

test("a parent or foal needs one unbroken piece of the source that joins the two horses", () => {
  const page = JSON.stringify({ text: "Sample Prissy. Sample Chant, Sample Bardella.\nDam of SAMPLE CARTEL. Closed by July." });
  const line = (said, words) => ({ said, words });
  assert.deepEqual(unprovenParents([line("Dam of Sample Cartel", "\"Dam of SAMPLE CARTEL\""), line("Entries closed by July", "x")], page, "Who is the sire of Sample Echo?", RULES), []);
  for (const bad of ["Sample Prissy. Sample Chant", "Sample Prissy ... dam of Sample Cartel", "", null]) assert.deepEqual(unprovenParents([line("Sire: Sample Chant", bad)], page, "Who is the sire of Sample Echo?", RULES), ["Sire: Sample Chant"], String(bad));
});

test("a parent stands when a source joins the two horses, however the AI copied it", () => {
  const page = plainPage("SAMPLE GUY: sire SAMPLE FROST, dam SAMPLE LADY. Bought at the Sample Chico sale. " + "word ".repeat(40) + "Sample Guy won."), line = (said) => ({ said, words: "SAMPLE GUY: … SAMPLE FROST" });
  const unproven = (said, asked = "Who is the sire of Sample Guy?") => unprovenParents([line(said)], page, asked, RULES);
  for (const fine of ["Sample Guy's sire is Sample Frost", "Sire: Sample Frost", "Sample Guy is out of Sample Lady"]) assert.deepEqual(unproven(fine), [], fine);
  assert.deepEqual(unproven("Sire: Sample Bug"), ["Sire: Sample Bug"]);
  assert.deepEqual(unproven("Sire: Sample Frost", "Who is the sire of Sample Echo?"), ["Sire: Sample Frost"]);
});

test("an unproven parent is written out of the answer, or said", async () => {
  const list = "sire: Sample High Grove | 104 | Sample High Grove ... Sample Cee\n===\nOK", without = "Its sire is not in what I found.";
  const r = await run([pass(step("", "web_search"), step(GOOD)), pass(step(list)), pass(step(without))]);
  assert.deepEqual([r.screen, r.rounds.length], [without, 3]);
  assert.match(r.rounds[2].last, /- sire: Sample High Grove/);
  assert.equal((await run([pass(step("", "web_search"), step(GOOD)), pass(step(list)), pass(step("OK"))])).screen, GOOD + NOT_MATCHED);
});

test("a lookup that failed or only asked for more is not a source", async () => {
  const real = (text) => text.includes("[104]"), dry = "Give 18 to 25 gallons a day.", cited = "Give 8 to 16 gallons a day [104].";
  const failed = (output) => pass([{ type: "start-step" }, { type: "tool-call", toolName: "horse_calculator" }, { type: "tool-result", toolName: "horse_calculator", output }, { type: "finish-step", finishReason: "tool-calls" }], step(dry));
  for (const output of [{ error: "Need the horse's weight" }, { found: 0 }, [], { partly: true, found: 1, facts: ["about something else"] }]) {
    const r = await run([failed(output), pass(step(cited)), OK()], true, real, async () => JSON.stringify({ text: "8 to 16 gallons", source: 104 }));
    assert.equal(r.screen, cited);
  }
});

test("Admin can switch each check off, and the second reading skips thinking unless Admin says so", async () => {
  const looked = () => pass(step("", "web_search"), step(BAD)), real = (text) => text.includes("[104]");
  assert.equal((await run([looked()], true, undefined, undefined, { ...RULES, review: false })).screen, BAD + NOT_MATCHED);
  assert.equal((await run([looked()], true, undefined, undefined, { ...RULES, review: false, sources: false })).screen, BAD);
  assert.equal((await run([pass(step("Yes, 24 of them."))], true, real, undefined, { ...RULES, lookUp: false, sources: false })).rounds.length, 1);
  assert.deepEqual((await run([looked(), OK()])).rounds.map((x) => x.think), [true, false]);
  assert.equal((await run([looked(), OK()], true, undefined, undefined, { ...RULES, reviewThinks: true })).rounds[1].think, true);
});

test("a scale the AI finds no words for is written out, and taken out when the AI keeps it", async () => {
  const start = "Feel over the ribs, the neck and the tail head every month, and write down what you find [104].\n", scale = "A 3 is Moderate.", list = "Score 3 is Moderate | 104 | NOT FOUND\n===\nOK";
  const first = () => pass(step("", "web_search"), step(start + scale));
  assert.equal((await run([first(), pass(step(list)), pass(step(start))])).screen.trim(), start.trim());
  const kept = await run([first(), pass(step(list)), pass(step("OK"))]);
  assert.ok(!kept.screen.includes("Moderate") && !kept.screen.includes(RULES.notMatched), kept.screen);
});

test("a short rewrite is used when most of the answer could not be shown; one that still says it carries the warning", async () => {
  const wrong = "The sire is Sample Chant, a roan horse who ran for years and years at many tracks and stood at stud a long time.", list = "sire: Sample Chant | 104 | NOT FOUND\n===\nOK";
  const first = () => pass(step("", "web_search"), step(wrong));
  assert.equal((await run([first(), pass(step(list)), pass(step("No page I read names it."))])).screen, "No page I read names it.");
  assert.equal((await run([first(), pass(step(list)), pass(step("The sire is Sample Chant."))])).screen, wrong + NOT_MATCHED);
});

test("a page of advice above a button is looked up too; a button alone is not", async () => {
  const button = (text) => pass([{ type: "start-step" }, { type: "text-delta", text }, { type: "tool-call", toolName: "open_feature" }, { type: "tool-result", toolName: "open_feature", output: { ok: true } }, { type: "finish-step", finishReason: "tool-calls" }]);
  const real = (text) => text.includes("[104]"), advice = "Put two fingers under the front of the saddle. ".repeat(6), found = "Sweat marks show how it sits [104].";
  assert.equal((await run([button(advice), pass(step(found)), OK()], true, real, async () => JSON.stringify({ text: "Sweat marks show how it sits", source: 104 }))).screen, found);
  assert.equal((await run([button("Here is the saddle photo check.")], true, real)).rounds.length, 1);
});

test("an AI that leaves the words out has not said there are none", async () => {
  const care = "Walk the horse for 10 to 15 minutes [104].", first = () => pass(step("", "web_search"), step(care));
  const page = { ...RULES, sources: false };
  assert.equal((await run([first(), pass(step("Walk 10 to 15 minutes | 104\n===\nOK"))], true, undefined, undefined, page)).screen, care);
});

test("a corrected pedigree without a worklist is used when fewer of its parents are unproven; copied notes never are", async () => {
  const page = "Sample Bar: sire Sample Sugar, dam Sample Flit. " + "word ".repeat(40) + " Sample Leo won.", wrong = "Sample Bar is by Sample Leo [104].", right = "Sample Bar is by Sample Sugar [104].";
  const looked = () => pass([{ type: "start-step" }, { type: "tool-call", toolName: "web_search" }, { type: "tool-result", toolName: "web_search", output: page }, { type: "finish-step", finishReason: "tool-calls" }], step(wrong));
  const real = (text) => text.includes("[104]");
  assert.equal((await run([looked(), pass(step(right))], true, real)).screen, right);
  assert.equal((await run([looked(), pass(step("Member notes: this member keeps a horse and is on the free plan."))], true, real)).screen, wrong);
});

test("a doubt about something the answer never says changes nothing", async () => {
  const care = "Walk the horse until it breathes easily [104].", list = "No parents of Sample Echo were listed | NOT FOUND\n===\nOK";
  const r = await run([pass(step("", "web_search"), step(care)), pass(step(list))]);
  assert.deepEqual([r.screen, r.rounds.length], [care, 2]);
});

test("a second reading that goes on and on is stopped, and its list counts as far as it got", async () => {
  const cutShort = (text) => pass([{ type: "start-step" }, { type: "text-delta", text }, { type: "finish-step", finishReason: "length" }]);
  const list = "sire: Sample High Grove | 104 | Sample High Grove is the sire\n".repeat(30);
  assert.equal((await run([pass(step("", "web_search"), step(GOOD)), cutShort(list)])).screen, GOOD);
  assert.equal((await run([pass(step("", "web_search"), step(GOOD)), cutShort(`${list}===\nIt is by Sam`)])).screen, GOOD);
});

test("a year no source gives is written out, whatever the AI says about it", async () => {
  const r = await run([pass(step("", "web_search"), step("It ran in 2016 and 1996.")), OK(), pass(step("It ran in 2016."))]);
  assert.equal(r.screen, "It ran in 2016.");
});

test("an answer the AI only calls OK still carries the warning for a dose or a parent no source gives", async () => {
  const kept = async (said, reply = "OK") => (await run([pass(step("", "web_search"), step(said)), pass(step(reply))])).screen;
  for (const said of ["Give 45 grams of bute.", BAD, "Give 8 grams of bute.", "**45 grams of bute a day**", "**Sire: Sample Nobody Here**", "- **Give 3-5 ml twice a day**"]) assert.equal(await kept(said), said + NOT_MATCHED, said);
  for (const fine of [GOOD, "**What to do first**\nCall the vet.", "Check 3 things, then call the vet."]) assert.equal(await kept(fine), fine);
});

test("a quotation shows a number only when it holds that same number, and a name only when it holds the whole name", async () => {
  const page = "Bute dose 2 grams twice a day. Resting pulse 28 to 44. Give the paste for five days. Sample High Grove is the sire.";
  const line = (said, words) => [{ said, words }], held = (item, said, words) => shown(item, line(said, words), page);
  const DOSE = "Bute dose 2 grams twice a day";
  assert.ok(!held("45", "Give 45 grams of bute twice a day", DOSE));
  assert.ok(!held("8", "Give 8 grams of bute twice a day", DOSE));
  assert.ok(!held("60", "A resting pulse is 60 to 80", "Resting pulse 28 to 44") && !held("80", "A resting pulse is 60 to 80", "Resting pulse 28 to 44"));
  assert.ok(held("5", "Give it 5 days", "Give the paste for five days"));
  assert.ok(!held("5", "Give it 5 days", "Give the gel for five days")); // no page says this
  assert.ok(!held("Sample Missy Baba", "Sire: Sample Missy Baba", "Sample High Grove is the sire"));
  const said = "Give 45 grams of bute twice a day.", quote = "Sample Cee Bee's Girl. Earned $109,702.50";
  assert.equal((await run([pass(step("", "web_search"), step(said)), pass(step(`${said} | 104 | ${quote}\n===\nOK`))])).screen, said + NOT_MATCHED);
  assert.deepEqual([5, 45, 120, 1500].map(numberInWords), ["five", "forty five", "one hundred twenty", "one thousand five hundred"]);
});

test("a warning that a dose is toxic is never taken out", () => {
  const line = (said) => [{ said, words: null, notFound: true }];
  assert.deepEqual(withoutWords(line("Do not give Bute 4 grams with other drugs"), RULES), []);
  assert.equal(withoutWords(line("Give Bute 4 grams with other drugs"), RULES).length, 1);
});
