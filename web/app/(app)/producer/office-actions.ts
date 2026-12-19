"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { getTz } from "@core/config/tz";
import { gateCoggins } from "@features/uploads-documents";
import { safeTz, zonedToUtc } from "@/lib/care-dates";
import {
  addLedger, addStaff, applyProducer, classById, createEvent, deleteDraftEvent, deleteRow, drawClass, eventEntries, eventForOffice, gateCogginsFor,
  finalizeClass, insertRow, postArenaStatus, postUpdate, removeStaff, saveRun, storeEventImage, updateEvent, updateRow, type EventAccess, type EventInput,
} from "@/lib/data/producer";
import {
  ARENA_STATUS, CLASS_KINDS, EVENT_KINDS, EXTRA_KINDS, LEDGER_KINDS, NO_TIME_CODES, SANCTION_STATUS, STAFF_ROLES,
  codeFromScan, defaultDivisionSplit, defaultPlacePcts, divisionsFor, entryCode, parseMoney, parsePct, parsePctList, slugify,
} from "@/lib/producer-core";
import type { OfficeResult } from "@/components/producer/office-form";

import { need } from "@core/data/need";
const isId = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);
const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const opt = (f: FormData, k: string, max = 300) => str(f, k, max) || null;
const keys = (list: readonly (readonly [string, string])[]) => list.map(([k]) => k);
const done = (message: string): OfficeResult => ({ ok: true, message, at: Date.now() });
const no = (message: string): OfficeResult => ({ ok: false, message, at: Date.now() });
const refresh = (eventId: string) => { revalidatePath(`/producer/events/${eventId}`, "layout"); revalidatePath("/producer"); };

function localTime(f: FormData, k: string, tz: string): string | null | "bad" {
  const v = str(f, k, 30);
  if (!v) return null;
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(v);
  return m ? zonedToUtc((m[1] ?? ""), (m[2] ?? ""), tz) : "bad";
}
const ymd = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

/** The event, when the signed-in member may run its office; otherwise an error result. */
type Office = { error: OfficeResult; a?: never } | { a: EventAccess; error?: never };
async function office(f: FormData, need: "staff" | "run" | "owner" = "run"): Promise<Office> {
  const id = f.get("event");
  if (!isId(id)) return { error: no("That event wasn't found.") };
  const a = await eventForOffice(id);
  if (a === "error") return { error: no("The event can't be read right now. Try again in a minute.") };
  if (!a || (need === "run" && !a.canRun) || (need === "owner" && !a.isOwner)) {
    return { error: no(need === "owner" ? "Only the event's owner can do that." : "Only this event's owner or office staff can do that.") };
  }
  return { a };
}

// ---------- Producer approval ----------

export async function applyProducerAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const org = str(f, "org", 120);
  const site = str(f, "website", 300);
  if (org.length < 2) return no("Add the name your events run under.");
  if (site && !/^https:\/\/\S+$/.test(site)) return no("The website should start with https://");
  const r = await applyProducer(org, opt(f, "about", 2000), site || null);
  if (!r.ok) return no(r.error);
  revalidatePath("/producer");
  return done("Sent. Staff check producer applications by hand. You can build your event as a draft meanwhile.");
}

// ---------- Event details ----------

async function readEvent(f: FormData): Promise<{ input: EventInput; error?: string }> {
  const tz = safeTz(str(f, "timezone", 60) || (await getTz()));
  const name = str(f, "name", 160);
  const kind = str(f, "kind", 20);
  const starts = str(f, "starts_on", 10);
  const ends = str(f, "ends_on", 10);
  const state = str(f, "state", 2).toUpperCase();
  const lat = str(f, "lat", 12);
  const lng = str(f, "lng", 12);
  const open = localTime(f, "entries_open_at", tz);
  const close = localTime(f, "entries_close_at", tz);
  const pay = str(f, "payment_link", 300);
  const added = parseMoney(f.get("added_money"));
  if (name.length < 2) return { input: {}, error: "Give the event a name." };
  if (!keys(EVENT_KINDS).includes(kind)) return { input: {}, error: "Pick what kind of event it is." };
  if (!ymd(starts)) return { input: {}, error: "Add the first day." };
  if (ends && !ymd(ends)) return { input: {}, error: "The last day isn't a date." };
  if (ends && ends < starts) return { input: {}, error: "The last day can't be before the first day." };
  if (state && !/^[A-Z]{2}$/.test(state)) return { input: {}, error: "Use the two-letter state, like TX." };
  if ((lat && !Number.isFinite(Number(lat))) || (lng && !Number.isFinite(Number(lng))) || Math.abs(Number(lat)) > 90 || Math.abs(Number(lng)) > 180) {
    return { input: {}, error: "The map spot should be two numbers, like 32.75 and -97.33." };
  }
  if (open === "bad" || close === "bad") return { input: {}, error: "Entry open and close need a date and time." };
  if (open && close && close < open) return { input: {}, error: "Entries can't close before they open." };
  if (pay && !/^https:\/\/\S+$/.test(pay)) return { input: {}, error: "The payment link should start with https://" };
  if (added == null || added < 0) return { input: {}, error: "Added money should be a dollar amount, like 500." };
  const disciplines = str(f, "disciplines", 400).split(",").map((d) => d.trim()).filter(Boolean).slice(0, 12).map((d) => d.slice(0, 40));
  return {
    input: {
      name, kind, disciplines, starts_on: starts, ends_on: ends || null, venue: opt(f, "venue", 160), city: opt(f, "city", 80), state: state || null,
      lat: lat ? Math.round(Number(lat) * 1e5) / 1e5 : null, lng: lng ? Math.round(Number(lng) * 1e5) / 1e5 : null, timezone: tz,
      entries_open_at: open, entries_close_at: close, payment_link: pay || null, contact: opt(f, "contact", 300), about: opt(f, "about", 4000),
      added_money_cents: added, terms_cover_publishing: f.get("terms") === "on",
    },
  };
}

async function attachImages(f: FormData, userId: string, eventId: string): Promise<{ patch: EventInput; error?: string }> {
  const patch: EventInput = {};
  for (const [field, kind, col] of [["flyer", "flyer", "flyer_path"], ["venue_map", "map", "venue_map_path"]] as const) {
    const file = f.get(field);
    if (file instanceof File && file.size > 0) {
      const r = await storeEventImage(userId, eventId, kind, file);
      if (!r.ok) return { patch, error: r.error };
      patch[col] = r.data;
    }
  }
  return { patch };
}

export async function createEventAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const me = await getMe();
  if (!me) return no("Sign in again.");
  const { input, error } = await readEvent(f);
  if (error) return no(error);
  const r = await createEvent({ ...input, name: input.name!, starts_on: input.starts_on!, slug: slugify(`${input.name} ${input.starts_on?.slice(0, 4)}`) });
  if (!r.ok) return no(r.error);
  const img = await attachImages(f, me.userId, r.data);
  if (Object.keys(img.patch).length) await updateEvent(r.data, img.patch);
  revalidatePath("/producer");
  redirect(`/producer/events/${r.data}?tab=classes${img.error ? "&note=image" : ""}`);
}

export async function saveEventAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f, "owner");
  if (!o.a) return o.error ?? null;
  const { input, error } = await readEvent(f);
  if (error) return no(error);
  const img = await attachImages(f, o.a.userId, o.a.event.id);
  if (img.error) return no(img.error);
  const r = await updateEvent(o.a.event.id, { ...input, ...img.patch });
  if (!r.ok) return no(r.error);
  refresh(o.a.event.id);
  return done("Saved.");
}

export async function setEventStatusAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f, "owner");
  if (!o.a) return o.error ?? null;
  const to = str(f, "to", 20);
  if (!["draft", "published", "cancelled", "final"].includes(to)) return no("Pick what to do.");
  const r = await updateEvent(o.a.event.id, { status: to });
  if (!r.ok) return no(r.error);
  refresh(o.a.event.id);
  return done(to === "published" ? "Published. Members can find it and enter." : to === "draft" ? "Unpublished. Only you and your staff see it now." : to === "final" ? "Marked final." : "Marked cancelled. Members see it's off.");
}

export async function deleteEventAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f, "owner");
  if (!o.a) return o.error ?? null;
  const r = await deleteDraftEvent(o.a.event.id);
  if (!r.ok) return no(r.error);
  revalidatePath("/producer");
  redirect("/producer");
}

// ---------- Classes ----------

function readClass(f: FormData, tz: string) {
  const kind = str(f, "kind", 20);
  const fee = parseMoney(f.get("fee"));
  const officeFee = parseMoney(f.get("office_fee"));
  const added = parseMoney(f.get("added"));
  const payback = parsePct(f.get("payback"), 100);
  const places = str(f, "places", 3);
  const split = str(f, "d_split", 6);
  const starts = localTime(f, "starts_at", tz);
  const max = str(f, "max_horses", 2);
  const name = str(f, "name", 120);
  if (!name) return { error: "Name the class." };
  if (!keys(CLASS_KINDS).includes(kind)) return { error: "Pick the class type." };
  if (fee == null || fee < 0 || officeFee == null || officeFee < 0 || added == null || added < 0) return { error: "Fees and added money should be dollar amounts." };
  if (officeFee > fee) return { error: "The office charge can't be more than the entry fee." };
  if (payback == null) return { error: "Payback should be a percent from 0 to 100." };
  if (places && !/^\d{1,2}$/.test(places)) return { error: "Places paid should be a number." };
  if (split && !(Number(split) > 0 && Number(split) <= 5)) return { error: "The division split should be seconds, like 0.5." };
  if (starts === "bad") return { error: "The start needs a date and time." };
  if (max && !/^\d{1,2}$/.test(max)) return { error: "Horses per rider should be a number." };
  return {
    row: {
      name, kind, discipline: opt(f, "discipline", 60), division_count: divisionsFor(kind), d_split: split ? Number(split) : 0.5,
      entry_fee_cents: fee, office_fee_cents: officeFee, added_money_cents: added, payback_pct: payback, places_paid: places ? Number(places) : null,
      starts_at: starts, max_horses_per_rider: max ? Number(max) : null, show_on_horsegpt: f.get("show") === "on",
    },
  };
}

export async function addClassAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f);
  if (!o.a) return o.error ?? null;
  const c = readClass(f, safeTz(o.a.event.timezone ?? (await getTz())));
  if (c.error) return no(c.error);
  const r = await insertRow("classes", { ...c.row, event_id: o.a.event.id }, "The class");
  if (!r.ok) return no(r.error);
  refresh(o.a.event.id);
  return done(`Added ${c.row!.name}.`);
}

export async function updateClassAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f);
  if (!o.a) return o.error ?? null;
  const id = f.get("class");
  if (!isId(id)) return no("That class wasn't found.");
  const c = readClass(f, safeTz(o.a.event.timezone ?? (await getTz())));
  if (c.error) return no(c.error);
  const r = await updateRow("classes", id, c.row!, "The class", o.a.event.id);
  if (!r.ok) return no(r.error);
  refresh(o.a.event.id);
  return done("Class saved.");
}

export async function classStatusAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f);
  if (!o.a) return o.error ?? null;
  const id = f.get("class");
  const to = str(f, "to", 20);
  if (!isId(id) || !["open", "closed"].includes(to)) return no("Pick what to do.");
  const r = await updateRow("classes", id, { status: to }, "The class", o.a.event.id);
  if (!r.ok) return no(r.error);
  refresh(o.a.event.id);
  return done(to === "closed" ? "Entries closed for this class." : "Entries open again for this class.");
}

export async function removeAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f);
  if (!o.a) return o.error ?? null;
  const id = f.get("id");
  const table = str(f, "table", 30);
  const tables = { classes: "The class", event_extras: "The extra", event_schedule: "The schedule line", event_sponsors: "The sponsor", volunteer_shifts: "The shift", event_sanctions: "The sanction" } as const;
  if (!isId(id) || !(table in tables)) return no("That wasn't found.");
  if (table === "classes") {
    const en = await eventEntries(o.a.event.id, id);
    if (en.state !== "ok" || en.rows.length) return no("This class has entries, so it stays. Close its entries instead.");
  }
  const r = await deleteRow(table as keyof typeof tables, id, o.a.event.id, tables[table as keyof typeof tables]);
  if (!r.ok) return no(r.error);
  refresh(o.a.event.id);
  return done("Removed.");
}

// ---------- Extras, schedule, sponsors ----------

export async function addExtraAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f);
  if (!o.a) return o.error ?? null;
  const kind = str(f, "kind", 20);
  const price = parseMoney(f.get("price"));
  const qty = str(f, "qty", 5);
  const lbl = str(f, "label", 120);
  if (!keys(EXTRA_KINDS).includes(kind)) return no("Pick what it is.");
  if (!lbl) return no("Name it, like \"Stall, per night\".");
  if (price == null || price < 0) return no("The price should be a dollar amount.");
  if (qty && !/^\d{1,4}$/.test(qty)) return no("How many should be a number.");
  const r = await insertRow("event_extras", { event_id: o.a.event.id, kind, label: lbl, price_cents: price, per_night: f.get("per_night") === "on", qty_available: qty ? Number(qty) : null }, "The extra");
  if (!r.ok) return no(r.error);
  refresh(o.a.event.id);
  return done(`Added ${lbl}.`);
}

export async function addScheduleAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f);
  if (!o.a) return o.error ?? null;
  const at = localTime(f, "starts_at", safeTz(o.a.event.timezone ?? (await getTz())));
  const lbl = str(f, "label", 160);
  const cls = f.get("class");
  if (!at || at === "bad") return no("Add the date and time.");
  if (!lbl) return no("Say what happens, like \"Exhibitions\".");
  const r = await insertRow("event_schedule", { event_id: o.a.event.id, starts_at: at, label: lbl, arena: opt(f, "arena", 60), class_id: isId(cls) ? cls : null }, "The schedule line");
  if (!r.ok) return no(r.error);
  refresh(o.a.event.id);
  return done("Added to the schedule.");
}

export async function addSponsorAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f);
  if (!o.a) return o.error ?? null;
  const name = str(f, "name", 120);
  const site = str(f, "website", 300);
  if (!name) return no("Add the sponsor's name.");
  if (site && !/^https:\/\/\S+$/.test(site)) return no("The website should start with https://");
  const r = await insertRow("event_sponsors", { event_id: o.a.event.id, name, website: site || null, level: opt(f, "level", 40), thanks_text: opt(f, "thanks", 500) }, "The sponsor");
  if (!r.ok) return no(r.error);
  refresh(o.a.event.id);
  return done(`Added ${name}.`);
}

// ---------- Staff, volunteers, sanctions ----------

export async function addStaffAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f, "owner");
  if (!o.a) return o.error ?? null;
  const handle = str(f, "person_handle", 40).toLowerCase().replace(/[^a-z0-9]/g, "");
  const role = str(f, "role", 20);
  if (!handle) return no("Search for the person by name and tap them.");
  if (!keys(STAFF_ROLES).includes(role)) return no("Pick their job.");
  const r = await addStaff(o.a.event.id, handle, role);
  if (!r.ok) return no(r.error);
  refresh(o.a.event.id);
  return done("Added. They see this event under Producer now.");
}

export async function removeStaffAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f, "owner");
  if (!o.a) return o.error ?? null;
  const user = f.get("user");
  if (!isId(user)) return no("That person wasn't found.");
  const r = await removeStaff(o.a.event.id, user, str(f, "role", 20));
  if (!r.ok) return no(r.error);
  refresh(o.a.event.id);
  return done("Removed.");
}

export async function addShiftAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f);
  if (!o.a) return o.error ?? null;
  const tz = safeTz(o.a.event.timezone ?? (await getTz()));
  const role = str(f, "role", 80);
  const a = localTime(f, "starts_at", tz);
  const b = localTime(f, "ends_at", tz);
  const count = Math.min(20, Math.max(1, Number(str(f, "count", 2)) || 1));
  if (!role) return no("Name the job, like \"Gate\" or \"Rake the alley\".");
  if (!a || !b || a === "bad" || b === "bad") return no("Add the start and end.");
  if (b <= a) return no("The shift has to end after it starts.");
  for (let i = 0; i < count; i++) {
    const r = await insertRow("volunteer_shifts", { event_id: o.a.event.id, role, starts_at: a, ends_at: b, note: opt(f, "note", 300) }, "The shift");
    if (!r.ok) return no(r.error);
  }
  refresh(o.a.event.id);
  return done(count > 1 ? `Added ${count} open shifts. Members can take them from the event page.` : "Added. Members can take it from the event page.");
}

export async function shiftStatusAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f);
  if (!o.a) return o.error ?? null;
  const id = f.get("id");
  const to = str(f, "to", 10);
  const hours = str(f, "hours", 6);
  if (!isId(id) || !["done", "no_show", "open"].includes(to)) return no("Pick what happened.");
  if (hours && !(Number(hours) >= 0 && Number(hours) <= 48)) return no("Hours should be 0 to 48.");
  const patch = to === "open" ? { status: "open", volunteer_id: null, hours_logged: null } : { status: to, hours_logged: hours ? Number(hours) : null };
  const r = await updateRow("volunteer_shifts", id, patch, "The shift", o.a.event.id);
  if (!r.ok) return no(r.error);
  refresh(o.a.event.id);
  return done("Saved.");
}

export async function addSanctionAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f);
  if (!o.a) return o.error ?? null;
  const assoc = str(f, "association", 120);
  const status = str(f, "status", 20) || "draft";
  const sent = str(f, "submitted_on", 10);
  if (assoc.length < 2) return no("Name the association, like NBHA.");
  if (!keys(SANCTION_STATUS).includes(status)) return no("Pick where it stands.");
  if (sent && !ymd(sent)) return no("The date sent isn't a date.");
  const id = f.get("id");
  const row = { association: assoc, status, submitted_on: sent || null, note: opt(f, "note", 1000), document_path: opt(f, "document", 300), decided_on: ["approved", "rejected"].includes(status) ? new Date().toISOString().slice(0, 10) : null };
  const r = isId(id) ? await updateRow("event_sanctions", id, row, "The sanction", o.a.event.id) : await insertRow("event_sanctions", { ...row, event_id: o.a.event.id }, "The sanction");
  if (!r.ok) return no(r.error);
  refresh(o.a.event.id);
  return done("Saved.");
}

// ---------- Office money ----------

export async function addLedgerAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f);
  if (!o.a) return o.error ?? null;
  const kind = str(f, "kind", 20);
  const amount = parseMoney(f.get("amount"));
  const cu = str(f, "client_uuid", 36);
  if (!keys(LEDGER_KINDS).includes(kind)) return no("Pick what kind of money it is.");
  if (amount == null || amount === 0) return no("Type the amount, like 150.");
  const out = ["payout", "refund", "expense"].includes(kind);
  const r = await addLedger({ event_id: o.a.event.id, kind, amount_cents: out ? -Math.abs(amount) : kind === "correction" ? amount : Math.abs(amount), payer_name: opt(f, "payer", 120), note: opt(f, "note", 500), client_uuid: isId(cu) ? cu : randomUUID() });
  if (!r.ok) return no(r.error);
  refresh(o.a.event.id);
  return done("Added to the office book.");
}

// ---------- Live arena status ----------

export async function arenaStatusAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const o = await office(f, "staff");
  if (!o.a) return o.error ?? null;
  const status = str(f, "status", 20);
  const msg = opt(f, "note", 300);
  const cls = f.get("class");
  if (status === "up_next" || status === "message") {
    if (!msg) return no("Type the message.");
    const r = await postUpdate(o.a.event.id, status, msg, isId(cls) ? cls : null);
    if (!r.ok) return no(r.error);
  } else {
    if (!keys(ARENA_STATUS).includes(status)) return no("Pick the arena status.");
    const r = await postArenaStatus(o.a.event.id, status, msg, isId(cls) ? cls : null);
    if (!r.ok) return no(r.error);
  }
  refresh(o.a.event.id);
  return done("Posted. Riders see it on the live board.");
}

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
  const c = cg.failed ? null : gateCoggins((() => { const r = cg.byEntry.get(first); return r ? { testedOn: r.tested_on, expiresOn: r.expires_on } : null; })(), today);
  const papers = c ? ` ${c.words}${c.state === "expired" || c.state === "none" ? ": check papers before they run." : "."}` : "";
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
