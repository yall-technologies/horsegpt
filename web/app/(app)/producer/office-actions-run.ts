"use server";
import { classById, drawClass, eventEntries, finalizeClass, insertRow, updateRow } from "@/lib/data/producer";
import { defaultDivisionSplit, defaultPlacePcts, entryCode, parsePctList } from "@/lib/producer-core";
import { liveNumbers } from "@core/policy/live";
import { SETTINGS } from "@core/policy/settings";
import { done, isId, no, office, opt, refresh, str } from "./office-shared";
import type { OfficeResult } from "@/components/producer/office-form";

// ---------- Entries and stalls ----------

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
  const set = await liveNumbers(["producer_draw_gap", "producer_drag_minutes"]);
  const gap = Number(str(f, "gap", 2) || set.producer_draw_gap);
  const spr = str(f, "seconds", 4);
  const every = str(f, "drag_every", 3);
  const mins = Number(str(f, "drag_minutes", 3) || set.producer_drag_minutes);
  const outside = (n: number, k: "producer_draw_gap" | "producer_run_seconds" | "producer_drag_every" | "producer_drag_minutes") => !(Number.isInteger(n) && n >= SETTINGS[k].min && n <= SETTINGS[k].max);
  if (outside(gap, "producer_draw_gap")) return no(`Runs between one rider's horses should be ${SETTINGS.producer_draw_gap.min} to ${SETTINGS.producer_draw_gap.max}.`);
  if (spr && outside(Number(spr), "producer_run_seconds")) return no(`Seconds per run should be ${SETTINGS.producer_run_seconds.min} to ${SETTINGS.producer_run_seconds.max}.`);
  if (every && outside(Number(every), "producer_drag_every")) return no(`Drag every should be ${SETTINGS.producer_drag_every.min} to ${SETTINGS.producer_drag_every.max} runs.`);
  if (outside(mins, "producer_drag_minutes")) return no(`A drag should take ${SETTINGS.producer_drag_minutes.min} to ${SETTINGS.producer_drag_minutes.max} minutes.`);
  const r = await drawClass(cls, { gap, secondsPerRun: spr ? Number(spr) : null, dragEvery: every ? Number(every) : null, dragMinutes: mins });
  if (!r.ok) return no(r.error);
  refresh(o.a.event.id);
  return done(r.data ? `Drawn: ${r.data} runs in order.` : "No entries to draw yet.");
}

export async function finalizeAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f);
  if (!o.a) return o.error ?? null;
  const cls = f.get("class");
  if (!isId(cls)) return no("Pick the class.");
  const k = await classById(cls);
  if (!k || k.event_id !== o.a.event.id) return no("That class isn't part of this event.");
  // A payout rule works out its own split, so there is nothing to read from the form.
  const byHand = k.payout_by !== "rule";
  const divs = str(f, "div_pcts", 80);
  const places = str(f, "place_pcts", 300);
  const divPcts = !byHand ? [] : divs ? parsePctList(divs, k.division_count) : defaultDivisionSplit(k.division_count);
  if (!divPcts) return no(`The division split needs ${k.division_count} percents that add up to 100.`);
  const placePcts = !byHand ? [] : places ? parsePctList(places) : defaultPlacePcts(k.places_paid ?? 4);
  if (!placePcts) return no("The place percents need to add up to 100.");
  const r = await finalizeClass(k, divPcts, placePcts, f.get("official") !== "no");
  if (!r.ok) return no(r.error);
  refresh(o.a.event.id);
  return done(`Placings and payouts worked out for ${r.data} runs.`);
}
