"use server";
import { revalidatePath } from "next/cache";
import { rpcSave } from "@/lib/data/bookings";
import { bookingError, dollarsToCents, parseOpenTimes } from "@/lib/booking-core";

export type BookState = { error?: string; done?: boolean; fields?: Record<string, string> };

const KINDS = new Set(["lesson", "stall", "service"]);

export async function requestBooking(_: BookState, form: FormData): Promise<BookState> {
  const offer = String(form.get("offer") ?? "");
  const startsAt = String(form.get("slot") ?? "");
  const fields = { horse: String(form.get("horse") ?? "").trim().slice(0, 120), note: String(form.get("note") ?? "").trim().slice(0, 1000) };
  if (!startsAt) return { error: "Pick a time first.", fields };
  const r = await rpcSave("booking_request", { p_offer: offer, p_starts_at: startsAt, p_horse: fields.horse || null, p_note: fields.note || null });
  if (!r.ok) return { error: bookingError(r.error), fields };
  revalidatePath("/book"); revalidatePath(`/book/${offer}`);
  return { done: true };
}

export async function saveOffer(_: BookState, form: FormData): Promise<BookState> {
  const get = (k: string) => String(form.get(k) ?? "").trim();
  const fields: Record<string, string> = {};
  for (const k of ["id", "kind", "title", "place", "details", "minutes", "capacity", "price", "tz", "start", "end"]) fields[k] = get(k);
  for (let d = 0; d < 7; d++) if (form.get(`day_${d}`)) fields[`day_${d}`] = "on";
  if (!KINDS.has(fields.kind)) return { error: "Pick lesson, stall or service.", fields };
  if (fields.title.length < 2) return { error: "Give it a name riders will know, like \"Private barrel lesson\".", fields };
  const minutes = Number(fields.minutes), capacity = Number(fields.capacity || "1");
  if (!Number.isInteger(minutes) || minutes < 15 || minutes > 1440) return { error: "How long is each booking? 15 minutes to 1 day.", fields };
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 200) return { error: "How many riders or horses fit in one time? 1 to 200.", fields };
  const price = dollarsToCents(fields.price);
  if (price === "bad") return { error: "Price: numbers only, like 60 or 45.50.", fields };
  const times = parseOpenTimes(form);
  if (!times.ok) return { error: times.error, fields };
  const r = await rpcSave("booking_offer_save", {
    p_id: fields.id || null, p_kind: fields.kind, p_title: fields.title, p_place: fields.place || null, p_details: fields.details || null,
    p_minutes: minutes, p_capacity: capacity, p_price_cents: price, p_open_times: times.times, p_tz: fields.tz || "America/Denver",
    p_active: form.get("active") !== "off",
  });
  if (!r.ok) return { error: bookingError(r.error), fields };
  revalidatePath("/book/manage"); revalidatePath("/book");
  return { done: true };
}

export async function setBookingStatus(form: FormData): Promise<void> {
  const id = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "");
  if (!["confirmed", "declined", "cancelled"].includes(status)) return;
  await rpcSave("booking_set_status", { p_id: id, p_status: status, p_note: String(form.get("note") ?? "").trim() || null });
  revalidatePath("/book"); revalidatePath("/book/manage");
}
