import type { ModelMessage, TextStreamPart, ToolSet } from "ai";
import type { AnswerEvent } from "./answer-event.ts";
import { MARKS, type CheckRules } from "./check-rules.ts";
import { lookItUp, readAgain, writeWithout, type Round } from "./checked-again.ts";
import { parentDoubts, reviewReply, shown, stillSays, unprovenParents, withoutSaying, withoutWords } from "./review-reply.ts";
import { unsupported } from "./unsupported.ts";
import { onlyPromises } from "./written-answer.ts";
import { nothingYet, writtenParts, type Written } from "./written-parts.ts";

type Pass = { fullStream: AsyncIterable<TextStreamPart<ToolSet>>; responseMessages: PromiseLike<ModelMessage[]> };
type Checks = {
  asked: ModelMessage[]; given: string; lookups: readonly string[]; beside: readonly string[]; ownListings?: readonly string[];
  start: (round: Round) => Pass; writeNow: (talk: ModelMessage[]) => Pass;
  /** Does the answer cite a real source it was given? Left out when it may come from anywhere, such as HorseGPT's own help. */
  sourced?: (text: string) => boolean;
  /** The question came with saved facts, so an answer without a lookup is read against those. */
  factsGiven?: boolean;
  /** Looks the question up without the AI, and gives back what came, or "". */
  lookUp?: () => Promise<string>;
  stopped: () => boolean; hasTime: (leastMs?: number) => boolean;
};
const YEAR = /^(?:1[89]|20)\d\d$/;
const CHECKING: AnswerEvent = { type: "tool", name: "check_answer" };

/** Writes the answer, then reads it against what the lookups gave back. The member reads the first one meanwhile. */
export async function* checkedParts(so: Written, rules: CheckRules, c: Checks): AsyncGenerator<AnswerEvent> {
  const talk = [...c.asked], last = c.asked.findLast((m) => m.role === "user")?.content;
  const question = typeof last === "string" ? last : "";
  const again = (pass: Pass) => async () => c.writeNow([...talk, ...await pass.responseMessages]);
  // A button needs no source. A page of advice above a button does.
  const onlyButton = () => so.button && so.text.length <= rules.promiseChars;
  const uncited = () => !onlyButton() && !!c.sourced && !c.sourced(so.text);
  const line = (text: string): AnswerEvent[] => (text ? [{ type: "text", text: `\n\n${text}` }] : []);

  let pass = c.start({ messages: talk, tools: true, think: true });
  yield* writtenParts(so, pass, again(pass), c.stopped, c.lookups, c.beside, c.ownListings);
  if (so.cut) return;

  const memory = !onlyButton() && (onlyPromises(so.text, rules.promiseChars) || (!so.looked && !(so.ownNone && !so.missed) && (so.partly || uncited())));
  if (memory && rules.lookUp) {
    so.trace.push("check:unread");
    if (!c.hasTime()) { yield* line(rules.notChecked); return; }
    const before = so.text;
    talk.push(...await pass.responseMessages);
    yield { type: "tool", name: "web_search" };
    const found = await c.lookUp?.().catch(() => "") ?? "";
    yield { type: "tool-done", name: "web_search" };
    so.trace.push(found ? "looked-up:found" : "looked-up:nothing");
    if (found) { so.given.push(found); so.looked = true; }
    const round = lookItUp(rules, talk, found);
    talk.push(...round.messages.slice(talk.length));
    pass = c.start(round);
    try {
      yield* writtenParts(so, pass, again(pass), c.stopped, c.lookups, c.beside, c.ownListings);
    } catch (e) {
      if (c.stopped()) throw e;
      so.cut = true;
    }
    if (so.cut) { // looking it up took too long: the answer it already had stands, and says what it is
      so.cut = false; so.text = before; so.trace.push("check:kept-first");
      yield { type: "step" };
      yield { type: "text", text: before };
      yield* line(rules.notChecked);
      return;
    }
  }

  const given = [c.given, ...so.given].join("\n");
  const unmatched = (text: string) => (rules.sources ? unsupported(text, given, rules) : []);
  const missing = unmatched(so.text);
  so.trace.push(`check:${missing.length}`);
  const doubt = (some: boolean) => line(memory && uncited() ? rules.notChecked : some ? rules.notMatched : "");
  if (!rules.review || (!missing.length && !so.looked && !c.factsGiven)) { yield* doubt(missing.length > 0); return; }
  if (!c.hasTime(rules.readMs)) { so.trace.push("review:no-time"); yield* line(rules.notRead); return; }

  /** One more round nobody sees. Null when it ran out of time or failed: the answer so far stays. A worklist that went on
   *  and on is stopped, and counts as far as it got. */
  const quietly = async (round: Round) => {
    const reply = nothingYet(), quiet = c.start(round);
    talk.push(...round.messages.slice(talk.length));
    try {
      for await (const ev of writtenParts(reply, quiet, () => Promise.reject(new Error("nothing written")), c.stopped, c.lookups, c.beside, c.ownListings)) void ev;
      if (reply.cut && reply.trace.includes("out-of-time")) return null;
      talk.push(...await quiet.responseMessages);
      return reply.cut ? `${reply.text.split(MARKS.divider)[0]}\n${MARKS.divider}\n${MARKS.ok}` : reply.text;
    } catch (e) {
      if (c.stopped()) throw e;
      return null;
    }
  };

  yield CHECKING;
  const first = so.text;
  talk.push(...await pass.responseMessages);
  const reply = await quietly(readAgain(rules, talk, missing));
  if (reply === null) { so.trace.push("review:cut"); yield* line(rules.notRead); return; }
  const { better: offered, lines } = reviewReply(reply, so.text, rules);
  // A correction that shows no words from a source counts only when it takes out something no source holds, or names fewer
  // parents that no source joins, and still cites what the first answer did.
  const bare = !!offered && !lines.length, now = bare ? unmatched(offered) : [];
  const fewer = () => now.length < missing.length || parentDoubts(offered!, given, question, rules) < parentDoubts(first, given, question, rules);
  const cites = () => !c.sourced || !c.sourced(first) || c.sourced(offered!);
  const better = bare && !(now.every((item) => missing.includes(item)) && cites() && fewer()) ? null : offered;
  const noWords = lines.filter((l) => l.notFound);
  so.trace.push(better ? "review:rewritten" : offered ? "review:no-words" : "review:ok", `quoted:${lines.length - noWords.length}`, `not-found:${noWords.length}`);
  if (better) so.text = better;
  // What the AI itself found no words for, and a parent or foal no source joins, yet the answer still says it: one such line
  // is taken out. For more of them, or where the cut would take the answer itself, it is written once more without them.
  const own = withoutWords(lines, rules);
  const doubted = [...new Set([...unprovenParents(lines, given, question, rules), ...own])];
  // A year is right or wrong: no source can say it "in other words", as one may a name or an amount.
  const years = missing.filter((item) => YEAR.test(item) && so.text.includes(item));
  const unproven = [...doubted.filter((said) => stillSays(so.text, said, question)), ...years];
  // What the software named and the AI kept counts as found only when the AI shows a source's words for it.
  const unshown = () => unmatched(so.text).filter((item) => !shown(item, lines, given));
  let settled = true;
  if (unproven.length) {
    const doubts = (text: string) => years.filter((year) => text.includes(year)).length + doubted.filter((said) => stillSays(text, said, question)).length;
    /** The text without the lines in doubt, or null when that would take too much of it. */
    const trimmed = (text: string) => {
      const cut = withoutSaying(text, unproven, question, rules.keepWords);
      return cut !== text && !doubts(cut) && cut.length >= text.length * rules.rewriteShare ? cut : null;
    };
    let how = "kept", cut = trimmed(so.text);
    if ((unproven.length > 1 || cut === null) && c.hasTime(rules.readMs)) {
      const without = await quietly(writeWithout(rules, talk, [...new Set([...unproven, ...unshown()])]));
      const again = without === null ? null : reviewReply(without, so.text, { ...rules, rewriteShare: 0 }).better; // short is fine: most of the answer could not be shown
      if (again && !onlyPromises(again, rules.promiseChars)) {
        if (!doubts(again)) { so.text = again; how = "rewritten"; }
        // It took some of it out, and reads better than the first answer with holes in it: only the rest is cut.
        else if (doubts(again) < unproven.length) cut = trimmed(again) ?? cut;
      }
    }
    if (how === "kept" && cut !== null) { so.text = cut; how = "taken-out"; }
    settled = how !== "kept";
    so.trace.push(`unproven:${unproven.length}`, `doubts:${how}`);
  }
  if (so.text !== first) {
    so.outLen += so.text.length;
    yield { type: "step" };
    yield { type: "text", text: so.text };
  }
  yield* doubt(!settled || unshown().length > 0);
}
