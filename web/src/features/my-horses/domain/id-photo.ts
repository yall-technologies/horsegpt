import { MARK, TEXT } from "../config/limits.ts";

export const SIDES = [["left", "Left side"], ["right", "Right side"], ["face", "Face"], ["front", "Front legs"], ["back", "Hind legs"]] as const;
export type Side = (typeof SIDES)[number][0];
/** One mark on a photo. x and y are percent across and down. */
export type Mark = { x: number; y: number; kind: string; note: string };
export type IdPhoto = { id: string; side: Side; photo_id: string; marks: Mark[]; url: string | null };

export const isSide = (v: unknown): v is Side => SIDES.some(([k]) => k === v);
const percent = (v: unknown) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(MARK.whole, Math.max(0, n)) : MARK.middle; };

/** Marks as saved or sent, cleaned: inside the photo, with a kind and a short note. A kind Admin has since taken off the list stays on the marks that have it. */
export function cleanMarks(sent: unknown): Mark[] {
  if (!Array.isArray(sent)) return [];
  return sent.filter((m) => m && typeof m === "object").map((m: Partial<Record<keyof Mark, unknown>>) => ({
    x: percent(m.x), y: percent(m.y), kind: String(m.kind ?? "").trim().slice(0, TEXT.kind) || "Other", note: String(m.note ?? "").trim().slice(0, TEXT.markNote),
  }));
}
export const markWords = (m: Mark) => [m.kind, m.note].filter(Boolean).join(": ");
