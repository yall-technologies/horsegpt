import { CODE } from "../config/limits.ts";

export const BREED_PAPERS = [["none", "This horse has no breed papers"], ["held", "The owner has the breed papers"], ["never_signed", "Breed papers exist but were never signed over"], ["lost", "The breed papers are lost"]] as const;
export type BreedPapers = (typeof BREED_PAPERS)[number][0];
export type PaperFacts = { name: string; barn_name: string | null; species: string; breed: string | null; sex: string | null; color: string | null; foaled: string | null; markings: string | null; sire: string | null; dam: string | null };
export type Paper = { id: string; code: string; facts: PaperFacts; dna_checked: boolean; breed_papers: BreedPapers; created_at: string; stopped_at: string | null };
export type PaperState = "current" | "changed" | "replaced" | "sold" | "stopped";
/** What a code shows to anyone. It never names a person. */
export type PaperView = Pick<Paper, "facts" | "dna_checked" | "breed_papers"> & { made_on: string; state: PaperState };
export type Said = { ok: boolean; message: string } | null;

const CODE_RE = /^[0-9A-F]{16}$/;
/** A code as typed or scanned: dashes, spaces and small letters are fine. */
export function paperCode(typed: unknown): string | null {
  const code = typeof typed === "string" ? typed.replace(/[\s-]/g, "").toUpperCase() : "";
  return CODE_RE.test(code) ? code : null;
}
export const showCode = (code: string) => (code.match(new RegExp(`.{${CODE.group}}`, "g")) ?? [code]).join("-");
export const paperPage = (code: string) => `/paper/${showCode(code)}`;
export const isBreedPapers = (v: string): v is BreedPapers => BREED_PAPERS.some(([k]) => k === v);
export const breedWords = (v: BreedPapers) => BREED_PAPERS.find(([k]) => k === v)?.[1] ?? "";
export const parentWords = (checked: boolean) => (checked ? "Sire and dam checked by a DNA lab" : "Sire and dam as the owner wrote them, not checked by DNA");

export const STATES: Record<PaperState, { title: string; body: string; good: boolean }> = {
  current: { title: "These papers are current", body: "What the paper says matches this horse on HorseGPT today.", good: true },
  changed: { title: "The horse’s page has changed", body: "Something printed on this paper was changed since it was made. Ask the owner for new papers.", good: false },
  replaced: { title: "There are newer papers", body: "The owner made newer papers for this horse. Ask to see those.", good: false },
  sold: { title: "This horse has a new owner", body: "These papers were made by an earlier owner. Ask the owner now for new ones.", good: false },
  stopped: { title: "The owner stopped these papers", body: "Don’t rely on them. Ask the owner for new ones.", good: false },
};

const NEED: Record<string, string> = { sex: "sex", color: "color", foaled: "year foaled" };
/** The database's refusal in plain words. */
export function paperRefused(message: string): string {
  const after = /HG_(?:NEED|LIMIT): ([^\n]+)/.exec(message)?.[1] ?? "";
  if (message.includes("HG_NEED")) return `Fill in the horse’s ${after.split(",").map((k) => NEED[k] ?? k).join(", ")} first, under Edit horse.`;
  if (message.includes("HG_LIMIT")) return `You can make papers ${after} times a day. Try again tomorrow.`;
  if (message.includes("HG_OFF")) return "This is switched off right now.";
  if (message.includes("HG_ALREADY")) return "This horse already has a test open.";
  if (message.includes("HG_NOT_FOUND") || message.includes("HG_STEP")) return "That already changed. Reload the page to see where it stands.";
  if (message.includes("Only an owner")) return "Only an owner or someone with full rights to this horse can do this.";
  return "It didn’t save. Check your signal and try again.";
}
