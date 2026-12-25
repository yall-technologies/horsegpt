import "server-only";
import { db } from "@core/data/db";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";

export type Saved<T = string> = { ok: true; id: T } | { ok: false; error: string };
export type ClassRow = { id: string; name: string; status: string };
const words = (e: { message?: string; code?: string } | null): string => {
  const m = e?.message ?? "";
  if (isMissing(e)) return "This isn't switched on yet. Nothing was lost: try again later.";
  if (/HG_NOT_PRODUCER/.test(m)) return "Only approved producers can publish events. Ask to be a producer below, then publish.";
  if (/HG_RATE_LIMIT/.test(m)) return "That's the most for today. Try again tomorrow.";
  if (/HG_TOO_MANY/.test(m)) return "That map has all the pins it can hold.";
  if (/HG_NAME_NEEDED/.test(m)) return "Type your name to confirm the file.";
  if (/HG_ROWS_NEED_REVIEW/.test(m)) return "Some rows are flagged. Fix or remove them, then publish.";
  if (/HG_BAD_STATUS/.test(m)) return "That file is already published.";
  if (/HG_NOT_ALLOWED|row-level security|permission denied|42501/.test(m) || e?.code === "42501") return "You can't change this event.";
  if (/duplicate key/.test(m)) return "That's already saved.";
  if (/check constraint|violates/.test(m)) return "Something in the form isn't allowed. Check the values and try again.";
  return "That didn't save. Check your signal and try again.";
};
export const fail = (e: { message?: string; code?: string } | null, where: string): { ok: false; error: string } => {
  if (!isMissing(e)) console.error(`[events data] ${where}:`, e?.message ?? e);
  return { ok: false, error: words(e) };
};

export async function eventClasses(eventId: string): Promise<Loaded<ClassRow>> {
  const { sb } = await db();
  return loadRows<ClassRow>(sb.from("classes").select("id,name,status").eq("event_id", eventId).order("sort").order("created_at").limit(200));
}
