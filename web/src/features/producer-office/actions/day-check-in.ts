"use server";
import { gateCoggins } from "@features/uploads-documents";
import { getTz } from "@core/config/tz";
import { need } from "@core/data/need";
import { safeTz } from "@/lib/care-dates";
import { eventEntries, gateCogginsFor, updateRow } from "@/lib/data/producer";
import { codeFromScan, entryCode } from "@/lib/producer-core";
import { done, no, office, refresh, str } from "@/app/(app)/producer/office-shared";
import type { OfficeResult } from "@/components/producer/office-form";

/** Checks in every run under a back number or entry code. `retry` means nothing was decided: send it again later. */
export async function checkInAction(_: OfficeResult, f: FormData): Promise<(NonNullable<OfficeResult> & { retry?: boolean }) | null> {
  const later = (message: string) => ({ ok: false, message, at: Date.now(), retry: true });
  const o = await office(f, "staff");
  if (!o.a) return o.error ?? null;
  const raw = str(f, "code", 400);
  if (!raw) return no("Type the back number or entry code, or scan the rider's QR.");
  const code = codeFromScan(raw);
  const list = await eventEntries(o.a.event.id);
  if (list.state !== "ok") return later("Entries can't be read right now. Try again.");
  const live = list.rows.filter((e) => !["scratched", "cancelled"].includes(e.status));
  const hits = live.filter((e) => entryCode(e.id) === code || (e.back_number ?? "").toUpperCase() === code);
  if (!hits.length) return no(`No entry with back number or code "${code}" at this event.`);
  const todo = hits.filter((e) => e.status !== "checked_in");
  // Papers check at the gate: the horse's Coggins on file (or not), on today's date where the event is.
  // Shown on every scan, including a re-scan of a rider who is already checked in.
  const cg = await gateCogginsFor(o.a.event.id);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: safeTz(o.a.event.timezone ?? (await getTz())) });
  const first = need(todo[0] ?? hits[0], "first scored run").id;
  const c = cg.failed ? null : gateCoggins((() => { const r = cg.byEntry.get(first); return r ? { testedOn: r.tested_on, expiresOn: r.expires_on } : null; })(), today);
  const papers = c ? ` ${c.words}${c.state === "expired" || c.state === "none" ? ": check papers before they run." : "."}` : "";
  const who = (e: (typeof hits)[number]) => `${e.rider_name ?? "Rider"} on ${e.horse_name ?? "horse"}${e.back_number ? `, back ${e.back_number}` : ""}`;
  if (!todo.length) return done(`${who(need(hits[0], "hits[0]"))} is already checked in.${papers}`);
  for (const e of todo) {
    const r = await updateRow("entries", e.id, { status: "checked_in" }, "Check-in", o.a.event.id);
    if (!r.ok) return later(r.error);
  }
  refresh(o.a.event.id);
  return done(`Checked in: ${todo.map(who).join(", ")}${todo.length > 1 ? ` (${todo.length} runs)` : ""}.${papers}`);
}
