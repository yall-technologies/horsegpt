// Plain words for where a horse fact came from, and the "Registry says X, you have Y" line. No imports (unit tested).
const SOURCE_WORDS: Record<string, string> = {
  registry: "The registry", dna_lab: "A DNA lab", admin: "HorseGPT staff", paper: "Your papers",
  member: "You", web: "The web", ai: "HorseGPT",
};
export const sourceWords = (s: string) => SOURCE_WORDS[s] ?? "Someone";

export function factLine(source: string, value: string, current: string | null, state: string): string {
  const who = sourceWords(source);
  const many = source === "paper";
  if (state === "conflict" && current) return `${who} ${many ? "say" : "says"} ${value}, you have ${current}`;
  return `${who} ${many ? "suggest" : "suggests"} ${value}`;
}

export const SIDES = ["sire", "dam"] as const;
export type Side = (typeof SIDES)[number];
export const isSide = (s: unknown): s is Side => s === "sire" || s === "dam";
