import { revalidatePath } from "next/cache";
import { zonedToUtc } from "@/lib/care-dates";
import { eventForOffice, type EventAccess } from "@/lib/data/producer";
import type { OfficeResult } from "@/components/producer/office-form";

export const isId = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);
export const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
export const opt = (f: FormData, k: string, max = 300) => str(f, k, max) || null;
export const keys = (list: readonly (readonly [string, string])[]) => list.map(([k]) => k);
export const done = (message: string): OfficeResult => ({ ok: true, message, at: Date.now() });
export const no = (message: string): OfficeResult => ({ ok: false, message, at: Date.now() });
export const refresh = (eventId: string) => { revalidatePath(`/producer/events/${eventId}`, "layout"); revalidatePath("/producer"); };

export function localTime(f: FormData, k: string, tz: string): string | null | "bad" {
  const v = str(f, k, 30);
  if (!v) return null;
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(v);
  return m ? zonedToUtc((m[1] ?? ""), (m[2] ?? ""), tz) : "bad";
}
export const ymd = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

/** The event, when the signed-in member may run its office; otherwise an error result. */
export type Office = { error: OfficeResult; a?: never } | { a: EventAccess; error?: never };
export async function office(f: FormData, need: "staff" | "run" | "owner" = "run"): Promise<Office> {
  const id = f.get("event");
  if (!isId(id)) return { error: no("That event wasn't found.") };
  const a = await eventForOffice(id);
  if (a === "error") return { error: no("The event can't be read right now. Try again in a minute.") };
  if (!a || (need === "run" && !a.canRun) || (need === "owner" && !a.isOwner)) {
    return { error: no(need === "owner" ? "Only the event's owner can do that." : "Only this event's owner or office staff can do that.") };
  }
  return { a };
}
