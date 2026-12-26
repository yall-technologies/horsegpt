import { addDays } from "../../../../lib/care-dates.ts";
import { TEXT } from "../config/limits.ts";
import type { TagView } from "./tag-view.ts";

export const PARTS = [["pedigree", "Sire and dam"], ["numbers", "Registration number"], ["papers", "Coggins and health certificate dates"], ["milestones", "Milestones"], ["results", "Results"]] as const;
export type Part = (typeof PARTS)[number][0];
export type HorseCard = { id: string; token: string; label: string; parts: Part[]; ends_on: string; opens: number; stopped_at: string | null };
export type CardResult = { starts_on: string | null; event: string; class: string | null; place: number | null; time_text: string | null; score: number | null; money_cents: number | null };
/** What a card's link shows. A part its maker didn't tick is null. */
export type CardView = Omit<TagView, "vets" | "alert"> & {
  label: string; ends_on: string; sire: string | null; dam: string | null;
  milestones: { happened_on: string; kind: string; title: string }[] | null; results: CardResult[] | null;
  papers: { kind: "coggins" | "health_certificate"; occurred_on: string; expires_on: string | null }[] | null; numbers: { value: string; registry: string | null }[] | null;
};
type Values = { label: string; parts: Part[]; note: string | null; ends_on: string };
export type ReadCard = { ok: true; values: Values } | { ok: false; message: string };
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const cardPage = (token: string) => `/card/${token}`;
export const isOpenCard = (c: Pick<HorseCard, "ends_on" | "stopped_at">, today: string) => !c.stopped_at && c.ends_on >= today;

export function readCard(form: FormData, today: string, most: number): ReadCard {
  const label = String(form.get("label") ?? "").replace(/\s+/g, " ").trim().slice(0, TEXT.cardName);
  const ends_on = String(form.get("ends") ?? "");
  if (!label) return { ok: false, message: "Type who the card is for." };
  if (!DAY.test(ends_on) || Number.isNaN(Date.parse(ends_on))) return { ok: false, message: "Pick the last day it opens." };
  if (ends_on < today) return { ok: false, message: "Pick a last day that hasn't passed." };
  if (ends_on > addDays(today, most)) return { ok: false, message: `A card can stay open up to ${most} days.` };
  const ticked = form.getAll("part").map(String);
  return { ok: true, values: { label, ends_on, parts: PARTS.flatMap(([k]) => (ticked.includes(k) ? [k] : [])), note: String(form.get("note") ?? "").trim().slice(0, TEXT.cardNote) || null } };
}

/** The database's refusal in plain words. */
export function cardRefused(message: string): string {
  const most = /: (\d+)/.exec(message)?.[1];
  if (message.includes("Only an owner")) return "Only an owner can make a card.";
  if (message.includes("HG_OFF")) return "Cards are switched off right now.";
  if (message.includes("HG_LIMIT")) return `This horse already has ${most} open cards. Close one first.`;
  if (message.includes("HG_DAY")) return `Pick a last day from today up to ${most} days out.`;
  return "It didn't save. Check your signal and try again.";
}
