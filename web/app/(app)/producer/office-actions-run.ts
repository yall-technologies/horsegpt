"use server";
import { revalidatePath } from "next/cache";
import { getTz } from "@core/config/tz";
import { gateCoggins } from "@features/uploads-documents";
import { need } from "@core/data/need";
import { safeTz } from "@/lib/care-dates";
import { classById, drawClass, eventEntries, eventForOffice, gateCogginsFor, finalizeClass, insertRow, saveRun, updateRow } from "@/lib/data/producer";
import { NO_TIME_CODES, codeFromScan, defaultDivisionSplit, defaultPlacePcts, entryCode, parsePctList } from "@/lib/producer-core";
import { done, isId, no, office, opt, refresh, str } from "./office-shared";
import type { OfficeResult } from "@/components/producer/office-form";

// ---------- Entries, stalls, check-in ----------

export async function addEntryAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f);
  if (!o.a) return o.error ?? null;
  const cls = f.get("class");
  const rider = str(f, "rider", 120);
  const horse = str(f, "horse", 120);
  if (!isId(cls)) return no("Pick the class.");
  if (!rider || !horse) return no("Add the rider and the horse.");
  const r = await insertRow("entries", { event_id: o.a.event.id, class_id: cls, rider_name: rider, horse_name: horse, notes: opt(f, "notes", 500) }, "The entry");
  if (!r.ok) return no(r.error);
  const back = str(f, "back", 10);
  await updateRow("entries", r.data, { status: "entered", ...(back ? { back_number: back } : {}) }, "The entry", o.a.event.id);
  refresh(o.a.event.id);
  return done(`Entered ${horse}. Entry code ${entryCode(r.data)}.`);
}

export async function updateEntryAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f, "staff");
  if (!o.a) return o.error ?? null;
  const id = f.get("entry");
  if (!isId(id)) return no("That entry wasn't found.");
  const status = str(f, "status", 20);
  const patch: Record<string, unknown> = {};
  if (f.has("back")) patch.back_number = opt(f, "back", 10);
  if (status) {
    if (!["pending", "entered", "paid", "checked_in", "scratched"].includes(status)) return no("Pick a status.");
    if (!o.a.canRun && status !== "checked_in") return no("The gate can check riders in; the office changes the rest.");
    patch.status = status;
  }
  const r = await updateRow("entries", id, patch, "The entry", o.a.event.id);
  if (!r.ok) return no(r.error);
  refresh(o.a.event.id);
  return done(status === "checked_in" ? "Checked in." : status === "scratched" ? "Scratched." : "Saved.");
}

export async function checkInAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f, "staff");
  if (!o.a) return o.error ?? null;
  const raw = str(f, "code", 400);
  if (!raw) return no("Type the back number or entry code, or scan the rider's QR.");
  const code = codeFromScan(raw);
  const list = await eventEntries(o.a.event.id);
  if (list.state !== "ok") return no("Entries can't be read right now. Try again.");
  const live = list.rows.filter((e) => !["scratched", "cancelled"].includes(e.status));
  const hits = live.filter((e) => entryCode(e.id) === code || (e.back_number ?? "").toUpperCase() === code);
  if (!hits.length) return no(`No entry with back number or code "${code}" at this event.`);
  const todo = hits.filter((e) => e.status !== "checked_in");
  // Papers check at the gate: the horse's Coggins on file (or not), on today's date where the event is.
  // Shown on every scan, including a re-scan of a rider who is already checked in.
  const cg = await gateCogginsFor(o.a.event.id);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: safeTz(o.a.event.timezone ?? (await getTz())) });
  const first = need(todo[0] ?? hits[0], "first scored run").id;
  const c = cg.failed ? null : gateCoggins((() => { const r = cg.byEntry.get(first); return r ? { testedOn: r.tested_on, expiresOn: r.expires_on, result: r.result } : null; })(), today);
  const papers = c ? ` ${c.words}${c.state !== "ok" && c.state !== "soon" ? ": check papers before they run." : "."}` : "";
  if (!todo.length) return done(`${need(hits[0], "hits[0]").horse_name ?? "That horse"} is already checked in.${papers}`);
  for (const e of todo) {
    const r = await updateRow("entries", e.id, { status: "checked_in" }, "Check-in", o.a.event.id);
    if (!r.ok) return no(r.error);
  }
  refresh(o.a.event.id);
  const names = todo.map((e) => `${e.rider_name ?? "Rider"} on ${e.horse_name ?? "horse"}`).join(", ");
  return done(`Checked in: ${names}${todo.length > 1 ? ` (${todo.length} runs)` : ""}.${papers}`);
}

export async function stallAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f, "staff");
  if (!o.a) return o.error ?? null;
  const id = f.get("id");
  const to = str(f, "to", 20);
  if (!isId(id) || !["confirmed", "checked_in", "cancelled"].includes(to)) return no("Pick what to do.");
  const r = await updateRow("stall_bookings", id, { status: to, stall_label: opt(f, "stall", 40) }, "The booking", o.a.event.id);
  if (!r.ok) return no(r.error);
  refresh(o.a.event.id);
  return done(to === "confirmed" ? "Confirmed." : to === "checked_in" ? "Checked in." : "Cancelled.");
}

// ---------- Draw, scoring, finalize ----------

export async function drawAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f);
  if (!o.a) return o.error ?? null;
  const cls = f.get("class");
  if (!isId(cls)) return no("Pick the class.");
  const gap = Number(str(f, "gap", 2) || 3);
  const spr = str(f, "seconds", 4);
  const every = str(f, "drag_every", 3);
  const mins = Number(str(f, "drag_minutes", 3) || 10);
  if (!(gap >= 1 && gap <= 20)) return no("Runs between one rider's horses should be 1 to 20.");
  if (spr && !(Number(spr) >= 10 && Number(spr) <= 3600)) return no("Seconds per run should be 10 to 3600.");
  if (every && !(Number(every) >= 1 && Number(every) <= 200)) return no("Drag every should be a number of runs.");
  const r = await drawClass(cls, { gap, secondsPerRun: spr ? Number(spr) : null, dragEvery: every ? Number(every) : null, dragMinutes: mins });
  if (!r.ok) return no(r.error);
  refresh(o.a.event.id);
  return done(r.data ? `Drawn: ${r.data} runs in order.` : "No entries to draw yet.");
}

export type RunInput = { entry: string; time: number | null; timeText: string | null; code: string | null; score: number | null; clientUuid: string };
export type RunSaved = { clientUuid: string; ok: boolean; message?: string; resultId?: string };

/** Saves runs from the scorer screen. Each run carries its own id so a resend after a dropped signal is harmless. */
export async function saveRunsAction(eventId: string, runs: RunInput[]): Promise<RunSaved[]> {
  if (!isId(eventId) || !Array.isArray(runs)) return [];
  const a = await eventForOffice(eventId);
  if (!a || a === "error" || !a.canRun) return runs.map((r) => ({ clientUuid: r.clientUuid, ok: false, message: "Only this event's office can save runs." }));
  const out: RunSaved[] = [];
  for (const r of runs.slice(0, 200)) {
    if (!isId(r.entry) || !isId(r.clientUuid)) { out.push({ clientUuid: String(r.clientUuid), ok: false, message: "That run wasn't found." }); continue; }
    const code = r.code && NO_TIME_CODES.includes(r.code) ? r.code : null;
    const time = code ? null : typeof r.time === "number" && r.time >= 0 && r.time < 100000 ? r.time : null;
    const score = typeof r.score === "number" && Number.isFinite(r.score) ? r.score : null;
    if (time == null && code == null && score == null) { out.push({ clientUuid: r.clientUuid, ok: false, message: "Add a time, a score or a no-time code." }); continue; }
    const s = await saveRun(r.entry, { time, timeText: code ?? (time != null ? time.toFixed(3) : null), code, score, clientUuid: r.clientUuid });
    out.push(s.ok ? { clientUuid: r.clientUuid, ok: true, resultId: s.data } : { clientUuid: r.clientUuid, ok: false, message: s.error });
  }
  revalidatePath(`/producer/events/${eventId}`, "layout");
  return out;
}

export async function finalizeAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f);
  if (!o.a) return o.error ?? null;
  const cls = f.get("class");
  if (!isId(cls)) return no("Pick the class.");
  const k = await classById(cls);
  if (!k || k.event_id !== o.a.event.id) return no("That class isn't part of this event.");
  const divs = str(f, "div_pcts", 80);
  const places = str(f, "place_pcts", 300);
  const divPcts = divs ? parsePctList(divs, k.division_count) : defaultDivisionSplit(k.division_count);
  if (!divPcts) return no(`The division split needs ${k.division_count} percents that add up to 100.`);
  const placePcts = places ? parsePctList(places) : defaultPlacePcts(k.places_paid ?? 4);
  if (!placePcts) return no("The place percents need to add up to 100.");
  const r = await finalizeClass(k, divPcts, placePcts, f.get("official") !== "no");
  if (!r.ok) return no(r.error);
  refresh(o.a.event.id);
  return done(`Placings and payouts worked out for ${r.data} runs.`);
}
