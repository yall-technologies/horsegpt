import { blockSchema, headSchema } from "./blocks.ts";
import { blocksFrom, isNumberBox, splitLines, type HeadDraft, type Part } from "./made-draft-model.ts";

export type FieldProblems = Readonly<Record<string, string>>;
export type Problems = { head: FieldProblems; parts: Readonly<Record<string, FieldProblems>>; form: string | null; any: boolean };

const HEAD_WORDS: Record<string, string> = {
  name: "Give it a name, 2 to 40 letters.",
  tagline: "Add one short line about it, 2 to 60 letters.",
  description: "Say what it's for, 2 to 600 letters.",
  category: "Pick a kind.",
  icon: "Pick a picture.",
  tone: "Pick a colour.",
};
const PART_WORDS: Record<string, string> = {
  text: "Write the words, up to 2000 letters.",
  label: "Give this a name, up to 80 letters.",
  items: "Add 1 to 60 lines, each up to 120 letters.",
  options: "Add 1 to 60 choices, one per line, each up to 120 letters.",
  hint: "Make the hint shorter.",
  unit: "Make the unit shorter.",
  to: "Pick a screen.",
};

/** Everything that still needs fixing before the app can be saved, each against its own box. */
export function problemsOf(head: HeadDraft, parts: readonly Part[]): Problems {
  const headBad: Record<string, string> = {};
  for (const issue of headSchema.safeParse(head).error?.issues ?? []) {
    const at = String(issue.path[0]);
    headBad[at] = HEAD_WORDS[at] ?? "Check this box.";
  }
  const partsBad: Record<string, Record<string, string>> = {};
  const flag = (id: string, at: string, words: string) => { partsBad[id] = { ...partsBad[id], [at]: words }; };
  blocksFrom(parts).forEach((block, n) => {
    const part = parts[n]!;
    for (const issue of blockSchema.safeParse(block).error?.issues ?? []) {
      const at = String(issue.path[0]);
      flag(part.id, at, PART_WORDS[at] ?? "Check this part.");
    }
    if (part.type === "field" && part.kind === "choice" && !splitLines(part.lines).length) flag(part.id, "options", PART_WORDS.options!);
    if (part.type === "total" && part.how !== "count" && !parts.some((p) => p.id === part.of && isNumberBox(p))) {
      flag(part.id, "of", "Pick a number or money box to add up. Add one first if there is none.");
    }
  });
  const form = parts.length ? null : "Add at least one part.";
  return { head: headBad, parts: partsBad, form, any: Boolean(form) || Object.keys(headBad).length > 0 || Object.keys(partsBad).length > 0 };
}
