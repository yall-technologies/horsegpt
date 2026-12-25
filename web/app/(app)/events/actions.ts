"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTz } from "@core/config/tz";
import { isYmd, safeTz, zonedToUtc } from "@/lib/care-dates";
import { isKind } from "@/lib/events-core";
import { isState } from "@core/config/states";
import {
  addEntryExtra, bookStall, cancelStall, changeEntry, deleteDraft, deletePlan, enterClass, removeEntryExtra, saveDraft, savePlan, setRsvp, setWatch, shift,
} from "@/lib/data/events";
import { typedCents } from "@core/money/cents";

export type FormResult = { ok: boolean; message: string } | null;

const uuid = (v: unknown) => (typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : null);
const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const int = (f: FormData, k: string, lo: number, hi: number, dflt: number) => {
  const n = Number(f.get(k));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : dflt;
};
const done = (slug: string, message: string): FormResult => {
  revalidatePath(`/events/${slug}`);
  revalidatePath("/events");
  return { ok: true, message };
};
const slugOf = (f: FormData) => {
  const s = str(f, "slug", 90);
  return /^[a-z0-9-]{3,90}$/.test(s) ? s : "";
};

export async function enterAction(_: FormResult, f: FormData): Promise<FormResult> {
  const eventId = uuid(f.get("event"));
  const classId = uuid(f.get("class"));
  const slug = slugOf(f);
  if (!eventId || !slug) return { ok: false, message: "That event wasn't found." };
  if (!classId) return { ok: false, message: "Pick a class to enter." };
  const horse = str(f, "horse", 60);
  const animalId = uuid(horse);
  const typed = str(f, "horse_name", 120);
  if (!animalId && !typed) return { ok: false, message: "Pick your horse, or type the horse's name." };
  const pref = str(f, "start_pref", 10);
  const r = await enterClass({
    eventId, classId, animalId, horseName: animalId ? null : typed, riderName: str(f, "rider_name", 120) || null,
    startPref: ["early", "middle", "late"].includes(pref) ? pref : "none", notes: str(f, "notes", 500) || null,
  });
  if (!r.ok) return { ok: false, message: r.error };
  return done(slug, "Entry sent to the show office. It's on your total below.");
}

export async function scratchAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(f.get("entry"));
  const slug = slugOf(f);
  if (!id || !slug) return { ok: false, message: "That entry wasn't found." };
  const r = await changeEntry(id, { status: "scratched" });
  if (!r.ok) return { ok: false, message: r.error };
  return done(slug, "Scratched. It's off your total. Ask the office about any refund.");
}

export async function changeEntryAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(f.get("entry"));
  const slug = slugOf(f);
  if (!id || !slug) return { ok: false, message: "That entry wasn't found." };
  const pref = str(f, "start_pref", 10);
  const r = await changeEntry(id, {
    rider_name: str(f, "rider_name", 120) || null, start_pref: ["early", "middle", "late"].includes(pref) ? pref : "none", notes: str(f, "notes", 500) || null,
  });
  if (!r.ok) return { ok: false, message: r.error };
  return done(slug, "Change saved.");
}

export async function extraAction(_: FormResult, f: FormData): Promise<FormResult> {
  const eventId = uuid(f.get("event"));
  const extraId = uuid(f.get("extra"));
  const slug = slugOf(f);
  if (!eventId || !slug) return { ok: false, message: "That event wasn't found." };
  if (!extraId) return { ok: false, message: "Pick what to add." };
  const r = await addEntryExtra(eventId, extraId, int(f, "qty", 1, 50, 1), uuid(f.get("entry")));
  if (!r.ok) return { ok: false, message: r.error };
  return done(slug, "Added to your total.");
}

export async function removeExtraAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(f.get("id"));
  const slug = slugOf(f);
  if (!id || !slug) return { ok: false, message: "That wasn't found." };
  const r = await removeEntryExtra(id);
  if (!r.ok) return { ok: false, message: r.error };
  return done(slug, "Removed.");
}

export async function stallAction(_: FormResult, f: FormData): Promise<FormResult> {
  const eventId = uuid(f.get("event"));
  const slug = slugOf(f);
  const [extraId = "", kind = ""] = str(f, "extra", 60).split(":");
  if (!eventId || !slug) return { ok: false, message: "That event wasn't found." };
  if (!uuid(extraId) || (kind !== "stall" && kind !== "rv")) return { ok: false, message: "Pick a stall or RV spot." };
  const arrive = str(f, "arrive", 10);
  const depart = str(f, "depart", 10);
  if (!isYmd(arrive) || !isYmd(depart)) return { ok: false, message: "Add the day you arrive and the day you leave." };
  if (depart < arrive) return { ok: false, message: "The leave day must be on or after the arrive day." };
  const r = await bookStall({ eventId, extraId, kind, arrive, depart, qty: int(f, "qty", 1, 20, 1), animalId: uuid(f.get("horse")), note: str(f, "note", 500) || null });
  if (!r.ok) return { ok: false, message: r.error };
  return done(slug, "Request sent. The office confirms it and gives you a stall number.");
}

export async function cancelStallAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(f.get("id"));
  const slug = slugOf(f);
  if (!id || !slug) return { ok: false, message: "That booking wasn't found." };
  const r = await cancelStall(id);
  if (!r.ok) return { ok: false, message: r.error };
  return done(slug, "Booking cancelled.");
}

export async function shiftAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(f.get("shift"));
  const slug = slugOf(f);
  const take = f.get("do") === "take";
  if (!id || !slug) return { ok: false, message: "That shift wasn't found." };
  const r = await shift(id, take);
  if (!r.ok) return { ok: false, message: r.error };
  return done(slug, take ? "Thanks! The shift is yours." : "Dropped. The shift is open for someone else.");
}

export async function rsvpAction(_: FormResult, f: FormData): Promise<FormResult> {
  const eventId = uuid(f.get("event"));
  const slug = slugOf(f);
  const status = str(f, "status", 12);
  if (!eventId || !slug) return { ok: false, message: "That event wasn't found." };
  if (status !== "going" && status !== "maybe" && status !== "not_going") return { ok: false, message: "Pick going, maybe or not going." };
  const r = await setRsvp(eventId, status, int(f, "guests", 0, 20, 0));
  if (!r.ok) return { ok: false, message: r.error };
  return done(slug, status === "not_going" ? "Saved: not going." : "Saved. The organizer can count you in.");
}

export async function watchAction(_: FormResult, f: FormData): Promise<FormResult> {
  const eventId = uuid(f.get("event"));
  const slug = slugOf(f);
  if (!eventId || !slug) return { ok: false, message: "That event wasn't found." };
  const on = f.get("on") === "1";
  const r = await setWatch(eventId, on);
  if (!r.ok) return { ok: false, message: r.error };
  return done(slug, on ? "Following. You'll get the draw, up-next and results alerts in the app." : "Stopped following.");
}

export async function planAction(_: FormResult, f: FormData): Promise<FormResult> {
  const eventId = uuid(f.get("event"));
  const slug = slugOf(f);
  if (!eventId || !slug) return { ok: false, message: "That event wasn't found." };
  const tz = safeTz(str(f, "tz", 60) || (await getTz()));
  const [entryId, entryRide] = str(f, "entry", 80).split("|");
  let runAt: string | null = null;
  const day = str(f, "day", 10);
  const time = str(f, "time", 5);
  if (isYmd(day) && /^\d{2}:\d{2}$/.test(time)) runAt = zonedToUtc(day, time, tz);
  else if (entryRide && !Number.isNaN(Date.parse(entryRide))) runAt = new Date(entryRide).toISOString();
  if (!runAt) return { ok: false, message: "Add the day and time you run (or pick an entry that has a run time)." };
  const r = await savePlan({
    eventId, entryId: uuid(entryId), animalId: uuid(f.get("horse")), runAt,
    haul: int(f, "haul", 0, 900, 60), warmup: int(f, "warmup", 0, 240, 30), tack: int(f, "tack", 0, 120, 20), feedHours: int(f, "feed", 0, 24, 4),
    notes: str(f, "notes", 1000) || null,
  });
  if (!r.ok) return { ok: false, message: r.error };
  return done(slug, "Show-day plan saved.");
}

export async function deletePlanAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(f.get("id"));
  const slug = slugOf(f);
  if (!id || !slug) return { ok: false, message: "That plan wasn't found." };
  const r = await deletePlan(id);
  if (!r.ok) return { ok: false, message: r.error };
  return done(slug, "Plan deleted.");
}

// ---------- Draft events (from a flyer) ----------

export async function saveDraftAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(f.get("id"));
  if (!id) return { ok: false, message: "That draft wasn't found." };
  const name = str(f, "name", 160);
  const start = str(f, "starts_on", 10);
  const end = str(f, "ends_on", 10);
  const close = str(f, "entries_close", 10);
  const state = str(f, "state", 2).toUpperCase();
  const link = str(f, "payment_link", 300);
  const kind = str(f, "kind", 20);
  if (name.length < 2) return { ok: false, message: "Add the event's name." };
  if (!isYmd(start)) return { ok: false, message: "Add the first day of the event." };
  if (end && (!isYmd(end) || end < start)) return { ok: false, message: "The last day must be on or after the first day." };
  if (state && !isState(state)) return { ok: false, message: "Pick the state from the list." };
  if (link && !/^https:\/\/\S+$/.test(link)) return { ok: false, message: "The entry or payment link should start with https://" };
  const classes: { id: string | null; name: string; feeCents: number; addedCents: number; remove: boolean }[] = [];
  const ids = f.getAll("class_id").map(String);
  const names = f.getAll("class_name").map(String);
  const fees = f.getAll("class_fee").map(String);
  const added = f.getAll("class_added").map(String);
  const removes = new Set(f.getAll("class_remove").map(String));
  for (let i = 0; i < names.length && i < 100; i++) {
    const cid = uuid(ids[i]);
    const nm = (names[i] ?? "").trim().slice(0, 120);
    if (!cid && !nm) continue;
    const feeCents = typedCents(fees[i]), addedCents = typedCents(added[i]);
    if (feeCents === "bad" || addedCents === "bad") return { ok: false, message: `The fee and added money for ${nm || "each class"} should be dollars, like 50 or 50.25.` };
    classes.push({ id: cid, name: nm || "Class", feeCents: feeCents ?? 0, addedCents: addedCents ?? 0, remove: Boolean(cid && removes.has(cid)) });
  }
  const r = await saveDraft(id, {
    name, kind: isKind(kind) ? kind : "show", starts_on: start, ends_on: end || null, venue: str(f, "venue", 160) || null, city: str(f, "city", 80) || null,
    state: state || null, entries_close_at: isYmd(close) ? `${close}T23:59:00Z` : null, payment_link: link || null, contact: str(f, "contact", 300) || null,
    about: str(f, "about", 4000) || null,
  }, classes);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(`/events/drafts/${id}`);
  revalidatePath("/events");
  return { ok: true, message: "Draft saved. Only you can see it." };
}

export async function deleteDraftAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(f.get("id"));
  if (!id) return { ok: false, message: "That draft wasn't found." };
  const r = await deleteDraft(id);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/events");
  redirect("/events?deleted=1");
}
