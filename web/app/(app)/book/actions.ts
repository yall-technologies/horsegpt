"use server";
import { revalidatePath } from "next/cache";
import { myOffers, rpcSave } from "@/lib/data/bookings";
import { bookingError, dollarsToCents, parseOpenTimes } from "@/lib/booking-core";

export type BookState = { error?: string; done?: boolean; note?: string; fields?: Record<string, string> };

const KINDS = new Set(["lesson", "stall", "service"]);

export async function requestBooking(_: BookState, form: FormData): Promise<BookState> {
  const offer = String(form.get("offer") ?? "");
  const startsAt = String(form.get("slot") ?? "");
  const box = (k: string, most: number) => String(form.get(k) ?? "").trim().slice(0, most);
  const fields = { horse: box("horse", 120), note: box("note", 1000), address: box("address", 300), animal: box("animal", 36) };
  const moving = box("moving", 36);
  if (!startsAt) return { error: "Pick a time first.", fields };
  if (moving) {
    const m = await rpcSave("booking_move", { p_id: moving, p_starts_at: startsAt });
    if (!m.ok) return { error: bookingError(m.error), fields };
    revalidatePath("/book"); revalidatePath("/book/manage");
    return { done: true, note: m.id === "requested" ? "They have to say yes to the new time. You'll get an alert." : "They got an alert with the new time." };
  }
  const r = await rpcSave("biz_book", { p_offer: offer, p_starts_at: startsAt, p: fields });
  if (!r.ok) return { error: bookingError(r.error), fields };
  revalidatePath("/book"); revalidatePath(`/book/${offer}`);
  return { done: true };
}

export async function saveOffer(_: BookState, form: FormData): Promise<BookState> {
  const get = (k: string) => String(form.get(k) ?? "").trim();
  const fields: Record<string, string> = {};
  for (const k of ["id", "kind", "title", "place", "details", "minutes", "capacity", "price", "tz", "start", "end"]) fields[k] = get(k);
  for (let d = 0; d < 7; d++) if (form.get(`day_${d}`)) fields[`day_${d}`] = "on";
  if (!KINDS.has((fields.kind ?? ""))) return { error: "Pick lesson, stall or service.", fields };
  if ((fields.title ?? "").length < 2) return { error: "Give it a name riders will know, like \"Private barrel lesson\".", fields };
  const minutes = Number(fields.minutes), capacity = Number(fields.capacity || "1");
  if (!Number.isInteger(minutes) || minutes < 15 || minutes > 1440) return { error: "How long is each booking? 15 minutes to 1 day.", fields };
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 200) return { error: "How many riders or horses fit in one time? 1 to 200.", fields };
  const price = dollarsToCents((fields.price ?? ""));
  if (price === "bad") return { error: "Price: numbers only, like 60 or 45.50.", fields };
  const times = parseOpenTimes(form);
  if (!times.ok) return { error: times.error, fields };
  const r = await rpcSave("booking_offer_save", {
    p_id: fields.id || null, p_kind: fields.kind, p_title: fields.title, p_place: fields.place || null, p_details: fields.details || null,
    p_minutes: minutes, p_capacity: capacity, p_price_cents: price, p_open_times: times.times, p_tz: fields.tz || "America/Denver",
    p_active: form.get("active") !== "off",
  });
  if (!r.ok) return { error: bookingError(r.error), fields };
  // No revalidatePath here: it made the answer wait for the whole Take bookings page (and the app menu) to be
  // drawn again, which took over 5 seconds on a phone. These pages read fresh data on every visit anyway; the
  // form shows "Saved" at once and then refreshes the list in the background (components/booking/offer-form.tsx).
  return { done: true };
}

// Close (no new bookings, existing ones stay) or reopen one of my offers, keeping everything else as is.
export async function setOfferOpen(form: FormData): Promise<void> {
  const id = String(form.get("id") ?? "");
  const open = form.get("open") === "on";
  const mine = await myOffers();
  const o = mine.rows.find((r) => r.offer.id === id)?.offer;
  if (!o) return;
  await rpcSave("booking_offer_save", {
    p_id: o.id, p_kind: o.kind, p_title: o.title, p_place: o.place, p_details: o.details, p_minutes: o.minutes, p_capacity: o.capacity,
    p_price_cents: o.price_cents, p_open_times: o.open_times, p_tz: o.tz, p_active: open,
  });
  revalidatePath("/book/manage"); revalidatePath("/book"); revalidatePath(`/book/${id}`);
}

export async function setBookingStatus(form: FormData): Promise<void> {
  const id = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "");
  if (!["confirmed", "declined", "cancelled"].includes(status)) return;
  await rpcSave("booking_set_status", { p_id: id, p_status: status, p_note: String(form.get("note") ?? "").trim() || null });
  revalidatePath("/book"); revalidatePath("/book/manage");
}
