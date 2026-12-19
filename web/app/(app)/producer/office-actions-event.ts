"use server";
import { randomUUID } from "node:crypto";
import { getTz } from "@core/config/tz";
import { safeTz } from "@/lib/care-dates";
import { addLedger, addStaff, insertRow, postArenaStatus, postUpdate, removeStaff, updateRow } from "@/lib/data/producer";
import { ARENA_STATUS, EXTRA_KINDS, LEDGER_KINDS, SANCTION_STATUS, STAFF_ROLES, parseMoney } from "@/lib/producer-core";
import { done, isId, keys, localTime, no, office, opt, refresh, str, ymd } from "./office-shared";
import type { OfficeResult } from "@/components/producer/office-form";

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
