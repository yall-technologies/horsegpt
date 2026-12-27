"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { parseDollars } from "@/lib/auction";
import { isYmd, zonedToUtc } from "@/lib/care-dates";
import { isPinKind, stripeTestReady, ticketProblems, videoLink, type TicketSale } from "@/lib/event-media";
import { parseTiming } from "@/lib/timing-import";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { formEncode } from "@features/plans-billing";
import { openSellerCheckout, saleTakesCards } from "@features/plans-billing/server";
import { ticketCheckoutParams } from "@/lib/event-tickets";
import {
  addClass, addPin, addStream, addTicket, applyProducer, createEvent, deletePin, deleteStream, deleteTicket, discardUpload, getEvent, getTicket,
  publishTiming, removeStagedRow, saveVisitInfo, setEventStatus, setMapPath, setSaved, setStreamLive, stageTiming, updateEvent, uploadMedia,
  type EventInput,
} from "@/lib/data/events-extra";

// Every write from the event screens (event page, producer tools, timing import). Each returns words the form shows.
export type ActResult = { ok: boolean; message: string } | null;

const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const uuid = (s: string) => (/^[0-9a-f-]{36}$/i.test(s) ? s : null);
const orNull = (s: string) => (s ? s : null);

function refresh(id: string) {
  revalidatePath(`/event/${id}`);
  revalidatePath(`/event/${id}/manage`);
  revalidatePath("/event");
}

/** The event, if the signed-in member runs it. */
async function runnable(id: string | null) {
  if (!id) return null;
  const e = await getEvent(id);
  return e.event && e.canRun ? e.event : null;
}
const NOT_YOURS: ActResult = { ok: false, message: "You can't change this event." };

function eventInput(f: FormData): EventInput | string {
  const name = str(f, "name", 160);
  const startsOn = str(f, "startsOn", 10);
  const endsOn = str(f, "endsOn", 10);
  const state = str(f, "state", 2).toUpperCase();
  if (name.length < 2) return "Give the event a name.";
  if (!isYmd(startsOn)) return "Pick the first day.";
  if (endsOn && (!isYmd(endsOn) || endsOn < startsOn)) return "The last day can't be before the first day.";
  if (state && !/^[A-Z]{2}$/.test(state)) return "State is two letters, like TX.";
  const kind = str(f, "kind", 20);
  return {
    name, startsOn, endsOn: orNull(endsOn), venue: orNull(str(f, "venue", 160)), city: orNull(str(f, "city", 80)), state: orNull(state),
    about: orNull(str(f, "about", 4000)), contact: orNull(str(f, "contact", 300)),
    kind: ["show", "rodeo", "race", "jackpot", "futurity", "clinic", "sale", "series", "other"].includes(kind) ? kind : "show",
  };
}

export async function createEventAction(_: ActResult, f: FormData): Promise<ActResult> {
  const i = eventInput(f);
  if (typeof i === "string") return { ok: false, message: i };
  const r = await createEvent(i);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/event");
  redirect(`/event/${r.id}/manage?tab=details&made=1`);
}

export async function updateEventAction(_: ActResult, f: FormData): Promise<ActResult> {
  const id = uuid(str(f, "event"));
  if (!(await runnable(id))) return NOT_YOURS;
  const i = eventInput(f);
  if (typeof i === "string") return { ok: false, message: i };
  const r = await updateEvent(id!, i);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(id!);
  return { ok: true, message: "Event details saved." };
}

export async function publishEventAction(_: ActResult, f: FormData): Promise<ActResult> {
  const id = uuid(str(f, "event"));
  if (!(await runnable(id))) return NOT_YOURS;
  const to = str(f, "to") === "draft" ? "draft" : "published";
  const r = await setEventStatus(id!, to);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(id!);
  return { ok: true, message: to === "published" ? "Published. Members can see the event now." : "Back to draft. Only you and your staff see it." };
}

export async function applyProducerAction(_: ActResult, f: FormData): Promise<ActResult> {
  const org = str(f, "org", 120);
  const site = str(f, "website", 300);
  if (org.length < 2) return { ok: false, message: "Type the name your events run under." };
  if (site && !/^https:\/\/\S+$/.test(site)) return { ok: false, message: "The website must start with https://" };
  const r = await applyProducer(org, orNull(str(f, "about", 2000)), orNull(site));
  return r.ok ? { ok: true, message: "Sent. Staff check by hand, then you can publish." } : { ok: false, message: r.error };
}

export async function toggleSaveAction(eventId: string, on: boolean): Promise<{ ok: boolean; message: string }> {
  const id = uuid(eventId);
  if (!id) return { ok: false, message: "That event isn't here." };
  const r = await setSaved(id, on);
  revalidatePath("/event");
  return r.ok ? { ok: true, message: on ? "Saved to your events." : "Removed from your saved events." } : { ok: false, message: r.error };
}

// ---------- tickets and visit info ----------
const NO_CARDS = "The producer can't take cards right now. Buy at the gate, or ask them.";
const NOT_STARTED = "Card checkout didn't start. Try again in a minute.";

export async function addTicketAction(_: ActResult, f: FormData): Promise<ActResult> {
  const id = uuid(str(f, "event"));
  if (!(await runnable(id))) return NOT_YOURS;
  const sale = (["link", "stripe", "gate", "free"].includes(str(f, "sale")) ? str(f, "sale") : "link") as TicketSale;
  const priceIn = str(f, "price", 12);
  const priceCents = priceIn ? parseDollars(priceIn) : null;
  if (priceIn && priceCents == null) return { ok: false, message: "Type the price in dollars, like 15 or 12.50." };
  const t = { name: str(f, "name", 80), priceCents, sale, buyUrl: orNull(str(f, "buyUrl", 500)) };
  const problems = ticketProblems(t);
  if (problems.length) return { ok: false, message: problems.join(" ") };
  const r = await addTicket(id!, { ...t, note: orNull(str(f, "note", 300)) });
  if (!r.ok) return { ok: false, message: r.error };
  refresh(id!);
  return { ok: true, message: `Ticket added: ${t.name}.` };
}

export async function deleteTicketAction(_: ActResult, f: FormData): Promise<ActResult> {
  const id = uuid(str(f, "event"));
  if (!(await runnable(id))) return NOT_YOURS;
  const r = await deleteTicket(str(f, "ticket"), id!);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(id!);
  return { ok: true, message: "Ticket removed." };
}

export async function visitInfoAction(_: ActResult, f: FormData): Promise<ActResult> {
  const id = uuid(str(f, "event"));
  if (!(await runnable(id))) return NOT_YOURS;
  const r = await saveVisitInfo(id!, {
    parking: orNull(str(f, "parking", 1000)), food: orNull(str(f, "food", 1000)), gates: orNull(str(f, "gates", 500)),
    getting_there: orNull(str(f, "getting_there", 1000)), accessibility: orNull(str(f, "accessibility", 1000)),
  });
  if (!r.ok) return { ok: false, message: r.error };
  refresh(id!);
  return { ok: true, message: "Visitor info saved." };
}

/** Card checkout for a ticket in Stripe TEST mode only. Without a test key it says payments aren't switched on. */
export async function buyTicketAction(_: ActResult, f: FormData): Promise<ActResult> {
  const t = await getTicket(str(f, "ticket"));
  if (!t || t.sale !== "stripe" || t.price_cents == null) return { ok: false, message: "That ticket can't be bought here." };
  const key = process.env.STRIPE_SECRET_KEY;
  if (!stripeTestReady(key)) return { ok: false, message: "Payments aren't switched on yet. Buy at the gate, or ask the producer." };
  const qty = Math.min(10, Math.max(1, Number(str(f, "qty", 2)) || 1));
  const { userId } = await db();
  if (!userId) return { ok: false, message: "Sign in to buy a ticket." };
  if (!(await saleTakesCards("ticket", t.id))) return { ok: false, message: NO_CARDS };
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const page = ticketCheckoutParams({ ticketId: t.id, eventId: t.event_id, name: t.name, priceCents: t.price_cents, qty, buyerId: userId }, origin);
  // While seller sign-up is on, the producer's own Stripe account is paid. Off, the sale goes on below as always.
  const toSeller = await openSellerCheckout({ kind: "ticket", sale: t.id, buyer: userId, qty, page: () => page });
  if (toSeller && "url" in toSeller) redirect(toSeller.url);
  if (toSeller) return { ok: false, message: toSeller.problem === "no_cards" ? NO_CARDS : NOT_STARTED };
  let url: string | null = null;
  try {
    const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" }, body: formEncode(page), cache: "no-store",
    });
    url = res.ok ? ((await res.json()) as { url?: string }).url ?? null : null;
  } catch { url = null; }
  if (!url) return { ok: false, message: NOT_STARTED };
  redirect(url);
}

// ---------- venue map ----------

export async function mapImageAction(_: ActResult, f: FormData): Promise<ActResult> {
  const id = uuid(str(f, "event"));
  const ev = await runnable(id);
  if (!ev) return NOT_YOURS;
  const file = f.get("map");
  if (!(file instanceof File) || !file.size) return { ok: false, message: "Pick a picture of the grounds." };
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return { ok: false, message: "Use a JPG, PNG or WebP picture." };
  if (file.size > 10 * 1024 * 1024) return { ok: false, message: "That picture is over 10 MB. Use a smaller one." };
  const { userId } = await db();
  const up = await uploadMedia(userId!, `maps/${id}`, file);
  if (!up.ok) return { ok: false, message: up.error };
  const r = await setMapPath(id!, up.id);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(id!);
  return { ok: true, message: "Map picture saved. Now tap the map to drop pins." };
}

export async function addPinAction(eventId: string, p: { kind: string; label: string; x: number; y: number }): Promise<{ ok: boolean; message: string; id?: string }> {
  const id = uuid(eventId);
  if (!(await runnable(id))) return NOT_YOURS!;
  const label = p.label.trim().slice(0, 60);
  if (!isPinKind(p.kind)) return { ok: false, message: "Pick what the pin marks." };
  if (!label) return { ok: false, message: "Give the pin a label, like Main arena." };
  if (![p.x, p.y].every((v) => Number.isFinite(v) && v >= 0 && v <= 100)) return { ok: false, message: "Tap inside the map." };
  const r = await addPin(id!, { kind: p.kind, label, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
  if (!r.ok) return { ok: false, message: r.error };
  refresh(id!);
  return { ok: true, message: `Pin added: ${label}.`, id: r.id };
}

export async function deletePinAction(eventId: string, pinId: string): Promise<{ ok: boolean; message: string }> {
  const id = uuid(eventId);
  if (!(await runnable(id))) return NOT_YOURS!;
  const r = await deletePin(pinId, id!);
  if (r.ok) refresh(id!);
  return r.ok ? { ok: true, message: "Pin removed." } : { ok: false, message: r.error };
}

// ---------- video ----------

export async function addStreamAction(_: ActResult, f: FormData): Promise<ActResult> {
  const id = uuid(str(f, "event"));
  if (!(await runnable(id))) return NOT_YOURS;
  const url = str(f, "url", 500);
  if (!videoLink(url)) return { ok: false, message: "Paste the full link to the stream or replay, starting with https://" };
  const title = str(f, "title", 120);
  if (!title) return { ok: false, message: "Give it a name, like Main arena or Day 1 replay." };
  const kind = str(f, "kind") === "replay" ? "replay" : "live";
  const tz = await getTz();
  const day = str(f, "day", 10);
  const startTime = str(f, "startTime", 5);
  const endTime = str(f, "endTime", 5);
  if (day && !isYmd(day)) return { ok: false, message: "Pick the day from the calendar." };
  const startsAt = day && startTime ? zonedToUtc(day, startTime, tz) : null;
  const endsAt = day && endTime ? zonedToUtc(day, endTime, tz) : null;
  if (startsAt && endsAt && endsAt <= startsAt) return { ok: false, message: "The end time must be after the start." };
  const r = await addStream(id!, { title, kind, url, classId: uuid(str(f, "class")), day: orNull(day), startsAt, endsAt, isLive: str(f, "live") === "on" });
  if (!r.ok) return { ok: false, message: r.error };
  refresh(id!);
  revalidatePath("/event/live");
  return { ok: true, message: `${kind === "live" ? "Stream" : "Replay"} added: ${title}.` };
}

export async function streamLiveAction(_: ActResult, f: FormData): Promise<ActResult> {
  const id = uuid(str(f, "event"));
  if (!(await runnable(id))) return NOT_YOURS;
  const on = str(f, "on") === "1";
  const r = await setStreamLive(str(f, "stream"), id!, on);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(id!);
  revalidatePath("/event/live");
  return { ok: true, message: on ? "Marked live now." : "Marked not live." };
}

export async function deleteStreamAction(_: ActResult, f: FormData): Promise<ActResult> {
  const id = uuid(str(f, "event"));
  if (!(await runnable(id))) return NOT_YOURS;
  const r = await deleteStream(str(f, "stream"), id!);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(id!);
  revalidatePath("/event/live");
  return { ok: true, message: "Video link removed." };
}

// ---------- timing files ----------

export async function stageTimingAction(eventId: string, input: { classId: string; newClass: string; fileName: string; text: string }): Promise<{ ok: boolean; message: string; uploadId?: string }> {
  const id = uuid(eventId);
  if (!(await runnable(id))) return NOT_YOURS!;
  if (input.text.length > 2_000_000) return { ok: false, message: "That file is over 2 MB. Export one class at a time." };
  if (!parseTiming(input.text).rows.length) return { ok: false, message: "No rows could be read from that file." };
  let classId = uuid(input.classId);
  const newName = input.newClass.trim().slice(0, 120);
  if (!classId && newName) {
    const c = await addClass(id!, newName);
    if (!c.ok) return { ok: false, message: c.error };
    classId = c.id;
  }
  if (!classId) return { ok: false, message: "Pick the class these times are for, or name a new one." };
  const r = await stageTiming(id!, classId, input.fileName || "timing file", input.text);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(id!);
  return { ok: true, message: `Saved ${r.count} rows as a draft. Check them below, then publish.`, uploadId: r.id };
}

export async function removeRowAction(_: ActResult, f: FormData): Promise<ActResult> {
  const id = uuid(str(f, "event"));
  if (!(await runnable(id))) return NOT_YOURS;
  const r = await removeStagedRow(str(f, "upload"), str(f, "row"));
  if (!r.ok) return { ok: false, message: r.error };
  refresh(id!);
  return { ok: true, message: "Row removed from the draft." };
}

export async function discardUploadAction(_: ActResult, f: FormData): Promise<ActResult> {
  const id = uuid(str(f, "event"));
  if (!(await runnable(id))) return NOT_YOURS;
  const r = await discardUpload(str(f, "upload"));
  if (!r.ok) return { ok: false, message: r.error };
  refresh(id!);
  return { ok: true, message: "Draft thrown away." };
}

export async function publishTimingAction(_: ActResult, f: FormData): Promise<ActResult> {
  const id = uuid(str(f, "event"));
  if (!(await runnable(id))) return NOT_YOURS;
  const name = str(f, "name", 120);
  if (name.length < 2) return { ok: false, message: "Type your name to confirm you have the right to post these times." };
  const r = await publishTiming(str(f, "upload"), name);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(id!);
  revalidatePath("/results");
  return { ok: true, message: "Published. The results are on the event page now." };
}
