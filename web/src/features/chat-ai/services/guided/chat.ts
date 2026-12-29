// The guided flow for the chat route. Reading comes first and may run out of time; only then are cards made, so none can turn up late.
import "server-only";
import { extractJson } from "@core/ai";
import { listHorses } from "@/lib/data/care";
import type { Turn } from "../../domain/guided/actions";
import { madeText, tapReply, withoutTaps, withTaps } from "../../domain/guided/chat-lines";
import { guidedFlow, type FlowResult } from "../../domain/guided/flow";
import type { Say } from "../../domain/guided/pieces";
import { ctxNow } from "../ctx-now";
import { actLoaders } from "./act-load";
import { loadMyRecords } from "./my-records";
import { proposeAll, type Card } from "./propose-all";
import { guidedSettings } from "./settings";

const MS = 1000;
export type GuidedChatInput = {
  message: string;
  /** The talk before this message, oldest first, word for word as it was saved. */
  before: readonly Turn[];
  /** The actions Admin has on. */
  allowed: ReadonlySet<string>;
  conversationId: string | null;
  usage: { userId: string; conversationId: string | null };
  /** The small helper on a page: a question the records can't answer may be about that page. */
  onPage: boolean;
  /** The member pressed Stop. */
  signal?: AbortSignal;
};
/** `reply`: said word for word. Otherwise the ordinary chat answers: "no actions" when there is nothing to do for the member,
 *  "ordinary" when the flow could not finish, so what they wanted is not known. */
export type GuidedChat = { reply: { text: string; actions: Card[] } } | "no actions" | "ordinary";

const stopped = (signal?: AbortSignal) => { if (signal?.aborted) throw new Error("stopped"); };

/** The flow's answer, or an error once the time is up. Asks still to come are not sent. */
async function read(input: GuidedChatInput, settings: Awaited<ReturnType<typeof guidedSettings>>, now: { today: string; tz: string }): Promise<FlowResult> {
  const { limits, words, emergency, questionWords, seconds } = settings, { today, tz } = now;
  const time = AbortSignal.any([AbortSignal.timeout(seconds * MS), ...(input.signal ? [input.signal] : [])]);
  const say: Say = async ({ system, prompt }) => {
    time.throwIfAborted();
    return String((await extractJson({ job: "chat", system, prompt, parse: (text) => text, usage: input.usage })).output);
  };
  const flow = async () => {
    const horses = await listHorses();
    return guidedFlow(say, input.message, withoutTaps(input.before), {
      act: { today, allowed: input.allowed, horses: horses.failed ? null : horses.rows, load: actLoaders(today, tz), words, questionWords, limits },
      question: { today, tz, words, ...limits, emergency },
      records: (message, before, extra) => loadMyRecords(message, before, today, tz, extra),
    });
  };
  const late = new Promise<never>((_, no) => { time.addEventListener("abort", () => no(time.reason), { once: true }); });
  return Promise.race([flow(), late]);
}

export async function guidedChat(input: GuidedChatInput): Promise<GuidedChat> {
  const tap = tapReply(input.message, input.before.at(-1)?.role === "assistant" ? input.before.at(-1)!.content : undefined);
  if (tap) return { reply: { text: tap, actions: [] } };
  try {
    const [settings, now] = await Promise.all([guidedSettings(), ctxNow()]);
    const result = await read(input, settings, now);
    stopped(input.signal);
    if (result === "not mine") return "no actions";
    if (result === "don't have it") return input.onPage ? "no actions" : { reply: { text: settings.unknown, actions: [] } };
    if ("answer" in result) return { reply: { text: result.answer.text, actions: result.answer.links } };
    const { did } = result;
    if ("ask" in did) return { reply: { text: withTaps(did.ask, did.taps), actions: [] } };
    if ("say" in did) return { reply: { text: did.say, actions: did.link ? [did.link] : [] } };
    const list = Array.isArray(did.propose) ? did.propose : [did.propose];
    const { made, cards } = await proposeAll(list, input.conversationId, now.today);
    return { reply: { text: madeText(made, list.length), actions: cards } };
  } catch (e) {
    if (!input.signal?.aborted) console.error("[guided] chat:", e instanceof Error ? e.message : e);
    return "ordinary";
  }
}
