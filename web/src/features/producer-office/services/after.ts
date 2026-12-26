import "server-only";
import { revalidatePath } from "next/cache";
import type { Saved } from "@core/data/db";
import { said, type OfficeResult } from "../domain/form";

/** What every office action does last: say what went wrong, or refresh the event's screens and say what was saved. */
export function after(r: Saved<unknown>, message: string, eventId?: string | null, ...paths: string[]): OfficeResult {
  if (!r.ok) return said(false, r.error);
  if (eventId) revalidatePath(`/producer/events/${eventId}`, "layout");
  for (const p of ["/producer", ...paths]) revalidatePath(p);
  return said(true, message);
}
