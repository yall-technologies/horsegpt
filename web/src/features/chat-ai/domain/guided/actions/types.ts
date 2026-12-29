import type { DescribedHorse, PickLimits, GuidedWords } from "../../../../../core/ai/guided/index.ts";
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
  horses: readonly DescribedHorse[] | null;
  load: Loaders;
  words: GuidedWords;
  questionWords: QuestionWords;
  limits: PickLimits;
};

export type Args = Record<string, unknown>;
export type Proposal = { key: string; args: Args };
export type ActResult =
  /** Several at once ("ran #22 3 times and #31 twice"): every one fully read. */
  | { propose: Proposal | Proposal[] }
  | { ask: string }
  | { say: string; link?: { href: string; label: string } }
  | "not an order";
