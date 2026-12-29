import type { NamedHorse, PickLimits, GuidedWords } from "../../../../../core/ai/guided/index.ts";
import type { QuestionWords } from "../../is-question.ts";

export type Turn = { role: "user" | "assistant"; content: string };
export type OpenItem = { id: string; title: string; kind: string; on: string; horseIds: string[] };
export type Records = { calendar: OpenItem[]; goals: string[]; ads: string[]; tags: string[] };
export type Need = keyof Records;
/** Each loader answers null when its list could not be read. */
export type Loaders = { [K in Need]: () => Promise<Records[K] | null> };

export type ActDeps = {
  today: string;
  /** The action names the chat route switched on. Nothing else can be reached. */
  allowed: ReadonlySet<string>;
  /** null when the horse list could not be read. */
  horses: readonly NamedHorse[] | null;
  load: Loaders;
  words: GuidedWords;
  questionWords: QuestionWords;
  limits: PickLimits;
};

export type Args = Record<string, unknown>;
export type ActResult =
  | { propose: { key: string; args: Args } }
  | { ask: string }
  | { say: string; link?: { href: string; label: string } }
  | "not an order";
