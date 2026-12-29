import type { DescribedHorse, PickLimits, GuidedWords } from "../pieces/index.ts";
import type { QuestionWords } from "../../is-question.ts";

export type Turn = { role: "user" | "assistant"; content: string };
export type OpenItem = { id: string; title: string; kind: string; on: string; horseIds: string[] };
/** An event the member can enter, with only the classes that are open. */
export type OpenShow = { slug: string; name: string; on: string; place: string; classes: { id: string; name: string }[] };
export type Records = { calendar: OpenItem[]; goals: string[]; ads: string[]; tags: string[]; shows: OpenShow[] };
export type Need = keyof Records;
/** Each loader answers null when its list could not be read. The message lets a long list be searched. */
export type Loaders = { [K in Need]: (message: string) => Promise<Records[K] | null> };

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
  /** `taps`: whole replies to the question, for the member to tap. */
  | { ask: string; taps?: readonly string[] }
  | { say: string; link?: { href: string; label: string } }
  | "not an order";
