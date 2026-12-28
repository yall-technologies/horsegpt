"use server";
import { readClassRules, readEventRules } from "@features/events-entries";
import { readClassPayout } from "@features/producer-office";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { getTz } from "@core/config/tz";
import { safeTz } from "@/lib/care-dates";
import { applyProducer, createEvent, deleteDraftEvent, deleteRow, eventEntries, insertRow, storeEventImage, updateEvent, updateRow, type EventInput } from "@/lib/data/producer";
import { CLASS_KINDS, EVENT_KINDS, divisionsFor, parseMoney, parsePct, slugify } from "@/lib/producer-core";
import { done, isId, keys, localTime, no, office, opt, refresh, str, ymd } from "./office-shared";
import type { OfficeResult } from "@/components/producer/office-form";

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
      added_money_cents: added, terms_cover_publishing: f.get("terms") === "on", ...readEventRules(f),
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
  const rules = readClassRules(f);
  if ("error" in rules) return { error: rules.error };
  const pay = readClassPayout(f);
  if ("error" in pay) return { error: pay.error };
  const kind = str(f, "kind", 20);
  const fee = parseMoney(f.get("fee"));
  const officeFee = parseMoney(f.get("office_fee"));
  const added = parseMoney(f.get("added"));
  // Left empty on a class paid by a rule, the rule's own payback counts.
  const ruleSetsPayback = !str(f, "payback") && pay.row.payout_by === "rule";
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
      entry_fee_cents: fee, office_fee_cents: officeFee, added_money_cents: added, payback_pct: ruleSetsPayback ? null : payback, places_paid: places ? Number(places) : null,
      starts_at: starts, max_horses_per_rider: max ? Number(max) : null, show_on_horsegpt: f.get("show") === "on", ...rules.row, ...pay.row,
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
