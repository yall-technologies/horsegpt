import "server-only";
import { z } from "zod";
import { db } from "@core/data/db";
import { listHorses, type Horse } from "@/lib/data/care";
import { listCalendar, type Occurrence } from "@/lib/data/calendar";
import { addDays } from "@/lib/care-dates";
import { AREAS, type AreaSlug } from "@/lib/areas";
import { CARE_KINDS } from "@/lib/care-kinds";
import { dayOf, matchHorse } from "../../domain/agent-policy";
import type { Ctx } from "./types";

// Shared helpers for the AI's actions (find a horse, a calendar item or a row by the member's words).
const BARE_4 = 4;
const BARE_60 = 60;
const BARE_365 = 365;
export const str = (n: number) => z.string().trim().min(1).max(n);
export const opt = (n: number) => z.string().trim().max(n).optional();

export async function horseFor(said: string | undefined | null): Promise<Horse | null | { error: string }> {
  if (!said?.trim()) return null;
  const { rows, failed } = await listHorses();
  if (failed) return { error: "Your horses could not be read right now. Try again in a minute." };
  const m = matchHorse(rows, said);
  if (m === "many") return { error: `More than one of your horses matches "${said}". Say the full name.` };
  if (!m) return { error: `"${said}" isn't one of your horses. Add it first, or say the name as it is on your horse list.` };
  return m;
}
// Undo of a record that is already gone (deleted on its page): the card is marked undone instead of failing.
export const ALREADY_GONE = "It was already removed.";
export const isErr = (x: unknown): x is { error: string } => !!x && typeof x === "object" && "error" in x;
export const money = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0 })}`;

export async function deleteRow(table: string, id: unknown) {
  if (typeof id !== "string") return { ok: false, error: "Nothing to undo." };
  const { sb } = await db();
  const { data, error } = await sb.from(table).delete().eq("id", id).select("id");
  if (error) return { ok: false, error: "Undo didn't go through. Try again, or delete it from its page." };
  return data?.length ? { ok: true } : { ok: false, error: ALREADY_GONE };
}


// A calendar item the member named ("the farrier", "Lucy's vet visit"), among open items from 60 days back to a year ahead.
export async function itemFor(said: string, horse: string | undefined, on: string | undefined, ctx: Ctx): Promise<Occurrence | { error: string }> {
  const h = await horseFor(horse);
  if (isErr(h)) return h;
  const { rows, failed } = await listCalendar(addDays(ctx.today, -BARE_60), addDays(ctx.today, BARE_365), ctx.tz, h ? { horseIds: [h.id] } : {}, { includeOverdue: true, limit: 500 });
  if (failed) return { error: "Your calendar could not be read right now. Try again in a minute." };
  const words = said.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !["the", "for", "and", "visit", "appointment"].includes(w));
  let hits = rows.filter((r) => words.every((w) => r.title.toLowerCase().includes(w) || r.kind.toLowerCase().includes(w)));
  if (!hits.length) hits = rows.filter((r) => words.some((w) => r.title.toLowerCase().includes(w)));
  const day = on ? dayOf(on, ctx.today) : null;
  if (day) hits = hits.filter((r) => r.on === day);
  // Same item repeating: act on its next open date.
  const seen = new Set<string>();
  hits = hits.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
  if (!hits.length) return { error: `Nothing open on your calendar matches "${said}"${day ? ` on ${day}` : ""}.` };
  if (hits.length > 1) return { error: `More than one calendar item matches "${said}": ${hits.slice(0, BARE_4).map((r) => `${r.title} (${r.on})`).join(", ")}. Say which one, or give its date.` };
  return hits[0] ?? { error: `Nothing matches "${said}".` };
}

// Pick one of the member's own rows by the words they used ("my 1D goal", "the bay gelding ad").
export function pickByWords<T extends { title: string }>(rows: T[], said: string, what: string): T | { error: string } {
  const words = said.toLowerCase().split(/[^a-z0-9$]+/).filter((w) => w.length > 1 && !["the", "my", "a", "an", "ad", "goal", "for"].includes(w));
  const exact = rows.filter((r) => r.title.toLowerCase() === said.trim().toLowerCase());
  let hits = exact.length ? exact : rows.filter((r) => words.every((w) => r.title.toLowerCase().includes(w)));
  if (!hits.length && words.length) hits = rows.filter((r) => words.some((w) => r.title.toLowerCase().includes(w)));
  if (!hits.length) return { error: `None of your ${what} matches "${said}".` };
  if (hits.length > 1) return { error: `More than one of your ${what} matches "${said}": ${hits.slice(0, BARE_4).map((r) => `"${r.title}"`).join(", ")}. Say which one.` };
  return hits[0] ?? { error: `Nothing matches "${said}".` };
}
export const AREA_KEYS = AREAS.map((a) => a.slug) as [AreaSlug, ...AreaSlug[]];

export const CARE_KEYS = CARE_KINDS.map((k) => k.key) as [string, ...string[]];
