// Event flyer import: what the model returns when it reads a show flyer, prize list or show bill (photo or PDF).
// The answer only fills a DRAFT event that the member checks and fixes before saving. No server imports here.
import { z } from "zod";

const FlyerClass = z.object({
  name: z.string().describe("Class name exactly as printed, e.g. 'Open 4D' or 'Youth Barrels'."),
  entry_fee: z.number().nullable().describe("Entry fee in dollars as printed, or null."),
  added_money: z.number().nullable().describe("Added money in dollars, or null."),
  starts: z.string().nullable().describe("Day/time the class starts as printed, e.g. 'Sat 10 AM', or null."),
});

export const FlyerReadSchema = z.object({
  is_event_flyer: z.boolean().describe("false when this file is not an event flyer, prize list or show bill."),
  name: z.string().nullable().describe("Event name as printed."),
  kind: z.enum(["show", "rodeo", "race", "jackpot", "futurity", "clinic", "sale", "series", "other"]).nullable(),
  starts_on: z.string().nullable().describe("First day as YYYY-MM-DD. Use the year printed; null when no date is printed."),
  ends_on: z.string().nullable().describe("Last day as YYYY-MM-DD, or null for a one-day event."),
  venue: z.string().nullable().describe("Arena or venue name."),
  city: z.string().nullable(),
  state: z.string().nullable().describe("Two-letter US state code."),
  entries_close: z.string().nullable().describe("Entry deadline as YYYY-MM-DD, or null."),
  payment_link: z.string().nullable().describe("A https:// link for entries or payment if printed, else null."),
  contact: z.string().nullable().describe("Show office or secretary contact exactly as printed (business contact only)."),
  about: z.string().nullable().describe("One or two plain sentences about the event: what, where, anything special (stalls, RV, rules)."),
  stall_price: z.number().nullable().describe("Stall price per night in dollars, or null."),
  rv_price: z.number().nullable().describe("RV hookup price per night in dollars, or null."),
  classes: z.array(FlyerClass).describe("Every class or division listed, in order."),
});
export type FlyerRead = z.infer<typeof FlyerReadSchema>;

// Starts with the same words as the papers reader so the test stand-in knows it is a file read.
export const FLYER_SYSTEM = `You read horse papers for HorseGPT. This file is an event flyer, prize list or show bill.
Fill the schema from this one file only. Copy names, dates, fees and places exactly as printed; anything not printed is null (never guess).
Dates as YYYY-MM-DD. Money in dollars as plain numbers. List every class with its fee and added money.
Never copy street addresses of private people, card numbers or bank details.`;

const ymd = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : null);
const clip = (s: string | null | undefined, n: number) => (s ? s.replace(/\s+/g, " ").trim().slice(0, n) || null : null);
const cents = (n: number | null | undefined) => (typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null);

export type DraftFromFlyer = {
  name: string; kind: string; startsOn: string; endsOn: string | null; venue: string | null; city: string | null; state: string | null;
  entriesCloseAt: string | null; paymentLink: string | null; contact: string | null; about: string | null;
  classes: { name: string; feeCents: number; addedCents: number }[];
  extras: { kind: "stall" | "rv"; label: string; priceCents: number }[];
};

/** Cleans what the model read into fields that fit the events table (bad values dropped, not guessed). */
export function draftFromFlyer(r: FlyerRead, fallbackDate: string): DraftFromFlyer {
  const start = ymd(r.starts_on);
  const end = ymd(r.ends_on);
  const state = r.state && /^[A-Za-z]{2}$/.test(r.state.trim()) ? r.state.trim().toUpperCase() : null;
  const link = r.payment_link && /^https:\/\/\S+$/.test(r.payment_link.trim()) ? r.payment_link.trim().slice(0, 300) : null;
  const close = ymd(r.entries_close);
  const extras: DraftFromFlyer["extras"] = [];
  const sp = cents(r.stall_price);
  if (sp != null) extras.push({ kind: "stall", label: "Stall (per night)", priceCents: sp });
  const rv = cents(r.rv_price);
  if (rv != null) extras.push({ kind: "rv", label: "RV hookup (per night)", priceCents: rv });
  return {
    name: clip(r.name, 160) ?? "Event from flyer",
    kind: r.kind ?? "show",
    startsOn: start ?? fallbackDate,
    endsOn: start && end && end >= start ? end : null,
    venue: clip(r.venue, 160), city: clip(r.city, 80), state,
    entriesCloseAt: close ? `${close}T23:59:00Z` : null,
    paymentLink: link, contact: clip(r.contact, 300), about: clip(r.about, 4000),
    classes: r.classes.slice(0, 60).map((c) => ({ name: clip(c.name, 120) ?? "Class", feeCents: cents(c.entry_fee) ?? 0, addedCents: cents(c.added_money) ?? 0 }))
      .filter((c) => c.name.length > 0),
    extras,
  };
}
