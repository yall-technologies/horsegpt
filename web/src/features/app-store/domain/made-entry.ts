import type { Answer, Block, EntryData, FieldBlock, HorseAnswer } from "./blocks";

/** What is in the boxes right now: text as typed, or the ticked lines of a checklist. */
export type RawAnswers = Readonly<Record<string, string | readonly string[]>>;

export const isHorse = (a: Answer): a is HorseAnswer => typeof a === "object" && !Array.isArray(a);

export function answerText(a: Answer): string {
  if (typeof a === "boolean") return a ? "Yes" : "No";
  if (Array.isArray(a)) return a.join("; ");
  if (typeof a === "object") return a.name;
  return String(a);
}

/** A typed number, allowing a dollar sign and commas. Null when it isn't one. */
export function numberFrom(text: string): number | null {
  const bare = text.replace(/[$,\s]/g, "");
  return /^-?(\d+(\.\d*)?|\.\d+)$/.test(bare) ? Number(bare) : null;
}

function fieldAnswer(b: FieldBlock, text: string, horses: readonly HorseAnswer[]): Answer | null {
  if (!text.trim()) return null;
  if (b.kind === "number" || b.kind === "money") return numberFrom(text);
  if (b.kind === "yes_no") return text === "yes";
  if (b.kind === "horse") return horses.find((h) => h.id === text) ?? null;
  return text.trim();
}

/** The boxes as an entry to save: numbers as numbers, empty ones left out. */
export function entryFrom(blocks: readonly Block[], raw: RawAnswers, horses: readonly HorseAnswer[]): { data: EntryData; problem: string | null } {
  const data: Record<string, Answer> = {};
  for (const b of blocks) {
    if (b.type === "checklist") {
      const ticked = raw[b.key];
      if (Array.isArray(ticked) && ticked.length) data[b.key] = b.items.filter((i) => ticked.includes(i));
    }
    if (b.type !== "field") continue;
    const text = raw[b.key];
    if (typeof text !== "string") continue;
    const answer = fieldAnswer(b, text, horses);
    if (answer !== null) data[b.key] = answer;
    else if (text.trim() && (b.kind === "number" || b.kind === "money")) return { data, problem: `${b.label} must be a number.` };
  }
  return { data, problem: null };
}

const joined = (now: readonly string[], kept: readonly string[]) => [...now, ...kept.filter((k) => !now.includes(k))];

/** The boxes and horses for changing a saved entry: what it already holds can still be picked, even if the app or the barn has lost it since. */
export function forChanging(blocks: readonly Block[], horses: readonly HorseAnswer[], data: EntryData): { blocks: Block[]; horses: HorseAnswer[] } {
  const named: HorseAnswer[] = [];
  const kept = blocks.map((b): Block => {
    if (b.type !== "field" && b.type !== "checklist") return b;
    const a = data[b.key];
    if (b.type === "checklist") return Array.isArray(a) ? { ...b, items: joined(b.items, a) } : b;
    if (b.kind === "choice" && typeof a === "string") return { ...b, options: joined(b.options ?? [], [a]) };
    if (b.kind === "horse" && a !== undefined && isHorse(a) && ![...horses, ...named].some((h) => h.id === a.id)) named.push(a);
    return b;
  });
  return { blocks: kept, horses: [...horses, ...named] };
}

/** A saved entry put back into the boxes, to change it. */
export function rawFrom(data: EntryData): RawAnswers {
  return Object.fromEntries(Object.entries(data).map(([key, a]) => {
    if (Array.isArray(a)) return [key, a];
    if (typeof a === "boolean") return [key, a ? "yes" : "no"];
    return [key, typeof a === "object" ? a.id : String(a)];
  }));
}
