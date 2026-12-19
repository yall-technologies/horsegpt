import { findDuplicate, normalizeBreed, splitBarnName } from "@/lib/horse-names";
import "server-only";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { db } from "@core/data/db";
import { listHorses, addCareRecord, callName, type Horse } from "@/lib/data/care";
import { addCalendarItem, listCalendar, getCalendarItem, moveCalendarItem, type Occurrence } from "@/lib/data/calendar";
import { addDays } from "@/lib/care-dates";
import { AREAS, type AreaSlug } from "@/lib/areas";
import { addReading, deleteReading } from "@/lib/data/health";
import { addExpense, deleteExpense } from "@/lib/data/money";
import { addLog, deleteLog, addGoal, deleteGoal, listGoals, setGoalDone, addPlan, deletePlan as deleteTrainingPlan } from "@/lib/data/ride";
import { addStock, deleteStock, listStock, addUse, deleteRow as deleteStockRow } from "@/lib/data/stock";
import { STOCK_KINDS, STOCK_USES, STOCK_SEXES } from "@/lib/stock-use";
import { enterClass, changeEntry, getEventPage } from "@/lib/data/events";
import { saveListing, setListingStatus, myListings, addAlert, removeAlert } from "@/lib/data/market";
import { CARE_KINDS, kindOf } from "@/lib/care-kinds";
import { EXPENSE_KINDS, type ExpenseKind } from "@/lib/expense-csv";
import { LOG_KINDS, GOAL_KINDS, type GoalKind } from "@/lib/ride-core";
import { KINDS as AD_KINDS, priceToCents, priceModesFor, parseFilters, describeFilters, alertFilters, nextStatuses, STATUS_LABEL, type Kind as AdKind, type ListingStatus } from "@/lib/market/core";
import { zonedToUtc } from "@/lib/care-dates";
import { dayOf, matchHorse, type ActionSpec } from "../domain/agent-policy";

// Everything the member's AI can do in HorseGPT, one entry per action. Each one calls the same data functions
// the app's own screens use, with the member's own sign-in, so row security decides what they may touch.
// To add an action: add an entry here (spec + input + run + undo). Inventory with every app action and its
// status: tab "AI agent actions" on the wave 1 checklist sheet.

export type Ctx = { today: string; tz: string };
export type Done = { ok: true; summary: string; result: Record<string, unknown>; link?: string } | { ok: false; error: string };
export type AgentAction<S extends z.ZodTypeAny = z.ZodTypeAny> = ActionSpec & {
  describe: string;
  input: S;
  /** One plain sentence for the card, written before it runs (confirm cards show this). */
  preview: (a: z.infer<S>, ctx: Ctx) => Promise<string | { error: string }>;
  run: (a: z.infer<S>, ctx: Ctx) => Promise<Done>;
  undo?: (result: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
};

// The registry's loose shape (each entry keeps its own exact input type through define()).
export type AnyAgentAction = ActionSpec & {
  describe: string; input: z.ZodTypeAny;
  preview: (a: any, ctx: Ctx) => Promise<string | { error: string }>;
  run: (a: any, ctx: Ctx) => Promise<Done>;
  undo?: (result: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
};

const define = <S extends z.ZodTypeAny>(a: AgentAction<S>) => a;
const str = (n: number) => z.string().trim().min(1).max(n);
const opt = (n: number) => z.string().trim().max(n).optional();

async function horseFor(said: string | undefined | null): Promise<Horse | null | { error: string }> {
  if (!said?.trim()) return null;
  const { rows, failed } = await listHorses();
  if (failed) return { error: "Your horses could not be read right now. Try again in a minute." };
  const m = matchHorse(rows, said);
  if (m === "many") return { error: `More than one of your horses matches "${said}". Say the full name.` };
  if (!m) return { error: `"${said}" isn't one of your horses. Add it first, or say the name as it is on your horse list.` };
  return m;
}
// Undo of a record that is already gone (deleted on its page): the card is marked undone instead of failing.
export const ALREADY_GONE = "It was already removed.";
const isErr = (x: unknown): x is { error: string } => !!x && typeof x === "object" && "error" in x;
const money = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0 })}`;

async function deleteRow(table: string, id: unknown) {
  if (typeof id !== "string") return { ok: false, error: "Nothing to undo." };
  const { sb } = await db();
  const { data, error } = await sb.from(table).delete().eq("id", id).select("id");
  if (error) return { ok: false, error: "Undo didn't go through. Try again, or delete it from its page." };
  return data?.length ? { ok: true } : { ok: false, error: ALREADY_GONE };
}


// A calendar item the member named ("the farrier", "Lucy's vet visit"), among open items from 60 days back to a year ahead.
async function itemFor(said: string, horse: string | undefined, on: string | undefined, ctx: Ctx): Promise<Occurrence | { error: string }> {
  const h = await horseFor(horse);
  if (isErr(h)) return h;
  const { rows, failed } = await listCalendar(addDays(ctx.today, -60), addDays(ctx.today, 365), ctx.tz, h ? { horseIds: [h.id] } : {}, { includeOverdue: true, limit: 500 });
  if (failed) return { error: "Your calendar could not be read right now. Try again in a minute." };
  const words = said.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !["the", "for", "and", "visit", "appointment"].includes(w));
  let hits = rows.filter((r) => words.every((w) => r.title.toLowerCase().includes(w) || r.kind.toLowerCase().includes(w)));
  if (!hits.length) hits = rows.filter((r) => words.some((w) => r.title.toLowerCase().includes(w)));
  const day = on ? dayOf(on, ctx.today) : null;
  if (day) hits = hits.filter((r) => r.on === day);
  // Same item repeating: act on its next open date.
  const seen = new Set<string>();
  hits = hits.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
  if (!hits.length) return { error: `Nothing open on your calendar matches "${said}"${day ? ` on ${day}` : ""}.` };
  if (hits.length > 1) return { error: `More than one calendar item matches "${said}": ${hits.slice(0, 4).map((r) => `${r.title} (${r.on})`).join(", ")}. Say which one, or give its date.` };
  return hits[0] ?? { error: `Nothing matches "${said}".` };
}

// Pick one of the member's own rows by the words they used ("my 1D goal", "the bay gelding ad").
function pickByWords<T extends { title: string }>(rows: T[], said: string, what: string): T | { error: string } {
  const words = said.toLowerCase().split(/[^a-z0-9$]+/).filter((w) => w.length > 1 && !["the", "my", "a", "an", "ad", "goal", "for"].includes(w));
  const exact = rows.filter((r) => r.title.toLowerCase() === said.trim().toLowerCase());
  let hits = exact.length ? exact : rows.filter((r) => words.every((w) => r.title.toLowerCase().includes(w)));
  if (!hits.length && words.length) hits = rows.filter((r) => words.some((w) => r.title.toLowerCase().includes(w)));
  if (!hits.length) return { error: `None of your ${what} matches "${said}".` };
  if (hits.length > 1) return { error: `More than one of your ${what} matches "${said}": ${hits.slice(0, 4).map((r) => `"${r.title}"`).join(", ")}. Say which one.` };
  return hits[0] ?? { error: `Nothing matches "${said}".` };
}
const AREA_KEYS = AREAS.map((a) => a.slug) as [AreaSlug, ...AreaSlug[]];

const CARE_KEYS = CARE_KINDS.map((k) => k.key) as [string, ...string[]];

export const AGENT_ACTIONS = {
  add_horse: define({
    key: "add_horse", label: "Add a horse", area: "horses", risk: "auto", reach: "private",
    describe: "Add a horse to the member's own horse list (private to them until they share it). Only for a horse they own or care for.",
    input: z.object({
      name: str(120).describe("Registered or show name"), barn_name: opt(60).describe("Nickname around the barn"),
      breed: opt(60), sex: z.enum(["mare", "gelding", "stallion", "filly", "colt"]).optional(), color: opt(40),
      foal_year: z.number().int().min(1950).max(2100).optional(), sire: opt(120), dam: opt(120),
    }),
    preview: async (a) => `Add ${a.name}${a.barn_name ? ` ("${a.barn_name}")` : ""} to your horses`,
    run: async (a) => {
      const { sb, userId } = await db();
      if (!userId) return { ok: false, error: "Sign in again." };
      const { rows } = await listHorses();
      // 2.98 / 2.99: a second copy of a horse (case, spaces, barn name) is caught; "X or Y" barn names split.
      const barn = splitBarnName(a.barn_name).barn;
      const dup = findDuplicate(rows.map((h) => ({ id: String(h.id), name: h.name ?? null, barn_name: (h as { barn_name?: string | null }).barn_name ?? null })), a.name, barn);
      if (dup) return { ok: false, error: `We already have ${dup.barn_name || dup.name} on your horse list. Open that horse instead of adding a second one.` };
      const year = a.foal_year && a.foal_year <= new Date().getUTCFullYear() ? a.foal_year : null;
      const { data, error } = await sb.from("animals").insert({
        name: a.name, barn_name: barn, breed: normalizeBreed(a.breed), sex: a.sex ?? null, color: a.color || null,
        foal_year: year, sire: a.sire || null, dam: a.dam || null, visibility: "private",
      }).select("id").single();
      if (error?.message?.includes("HG_RATE_LIMIT")) return { ok: false, error: "You've added 50 horses today. You can add more tomorrow." };
      if (error || !data) return { ok: false, error: "The horse didn't save. Try again." };
      const id = (data as { id: string }).id;
      return { ok: true, summary: `Added ${a.name} to your horses`, result: { table: "animals", id }, link: `/care/${id}` };
    },
    undo: (r) => deleteRow("animals", r.id),
  }),

  log_care: define({
    key: "log_care", label: "Log care", area: "barn care", risk: "auto", reach: "private",
    describe: `Save a care record that already happened on one of the member's horses: shots, Coggins, deworming, farrier, dental, vet visit, medication, feed change, note. kind is one of: ${CARE_KEYS.join(", ")}.`,
    input: z.object({
      horse: str(120).describe("The horse's name as the member said it"), kind: z.enum(CARE_KEYS),
      date: opt(10).describe("YYYY-MM-DD, or today / yesterday. Default today"), title: opt(120),
      product: opt(120).describe("Vaccine, dewormer or medicine name"), dose: opt(60), given_by: opt(120).describe("Vet or farrier name"),
      findings: opt(1000).describe("What was found or done, in the member's words"), cost: z.number().min(0).max(100000).optional().describe("Dollars"),
      next_in_weeks: z.number().int().min(1).max(104).optional().describe("When the next one is due, in weeks, if the member said"),
    }),
    preview: async (a, ctx) => {
      const h = await horseFor(a.horse);
      if (isErr(h)) return h;
      return `Log ${kindOf(a.kind)?.label ?? a.kind}${a.product ? ` (${a.product})` : ""} for ${h ? callName(h) : a.horse}, ${dayOf(a.date, ctx.today) ?? a.date}`;
    },
    run: async (a, ctx) => {
      const h = await horseFor(a.horse);
      if (isErr(h)) return { ok: false, error: h.error };
      if (!h) return { ok: false, error: "Say which horse." };
      const date = dayOf(a.date, ctx.today);
      if (!date) return { ok: false, error: "Say the date like 2026-12-14, today or yesterday." };
      if (date > ctx.today) return { ok: false, error: "That date is in the future. Ask me to add a reminder instead." };
      const k = kindOf(a.kind)!;
      const details: Record<string, string> = {};
      if (a.product) details.product = a.product;
      if (a.dose) details.dose = a.dose;
      if (a.given_by) details.givenBy = a.given_by;
      if (a.findings) details.findings = a.findings;
      const title = a.title || (a.product ? a.product : k.label);
      const saved = await addCareRecord({ animalId: h.id, area: k.area, kind: a.kind, title, date, details, cost: a.cost ?? null });
      if (!saved.ok) return { ok: false, error: saved.error };
      let dueId: string | null = null;
      if (a.next_in_weeks) {
        const d = new Date(date + "T12:00:00Z");
        d.setUTCDate(d.getUTCDate() + a.next_in_weeks * 7);
        const due = await addCalendarItem({
          animalId: h.id, area: k.area, kind: a.kind, title: `${title} due`, startsAt: zonedToUtc(d.toISOString().slice(0, 10), null, ctx.tz),
          allDay: true, sourceKind: "care_record", sourceId: saved.id,
        });
        if (due.ok) dueId = due.id;
      }
      return { ok: true, summary: `Logged ${title} for ${callName(h)} on ${date}${dueId ? `, next one on the calendar` : ""}`, result: { table: "care_records", id: saved.id, due: dueId }, link: `/care/${h.id}` };
    },
    undo: async (r) => {
      const { sb } = await db();
      if (typeof r.due === "string") await sb.from("calendar_events").delete().eq("id", r.due);
      await sb.from("expenses").delete().eq("care_record_id", String(r.id));
      return deleteRow("care_records", r.id);
    },
  }),

  log_vitals: define({
    key: "log_vitals", label: "Log vitals", area: "health", risk: "auto", reach: "private",
    describe: "Save a temperature (F), pulse, breathing rate, weight (lb) or body score for one of the member's horses.",
    input: z.object({
      horse: str(120), date: opt(10), temp_f: z.number().min(90).max(110).optional(), pulse: z.number().int().min(10).max(200).optional(),
      resp: z.number().int().min(4).max(120).optional(), weight_lb: z.number().min(50).max(3000).optional(), bcs: z.number().min(1).max(9).optional(), note: opt(500),
    }),
    preview: async (a) => `Save vitals for ${a.horse}`,
    run: async (a, ctx) => {
      const h = await horseFor(a.horse);
      if (isErr(h)) return { ok: false, error: h.error };
      if (!h) return { ok: false, error: "Say which horse." };
      if (a.temp_f == null && a.pulse == null && a.resp == null && a.weight_lb == null && a.bcs == null) return { ok: false, error: "Give at least one number." };
      const date = dayOf(a.date, ctx.today) ?? ctx.today;
      const r = await addReading(h.id, date, { vitals: true, temp_f: a.temp_f, pulse: a.pulse, resp: a.resp, weight_lb: a.weight_lb, bcs: a.bcs, note: a.note });
      if (!r.ok) return { ok: false, error: r.error };
      const bits = [a.temp_f != null && `${a.temp_f}°F`, a.pulse != null && `pulse ${a.pulse}`, a.resp != null && `breathing ${a.resp}`, a.weight_lb != null && `${a.weight_lb} lb`, a.bcs != null && `body score ${a.bcs}`].filter(Boolean);
      return { ok: true, summary: `Saved ${callName(h)}'s vitals: ${bits.join(", ")}`, result: { table: "care_records", id: r.id }, link: `/health/${h.id}` };
    },
    undo: async (r) => { const x = await deleteReading(String(r.id)); return x.ok ? { ok: true } : { ok: false, error: x.error }; },
  }),

  add_reminder: define({
    key: "add_reminder", label: "Add a reminder", area: "calendar", risk: "auto", reach: "private",
    describe: "Put something coming up on the member's calendar (farrier, shots due, show, lesson), optionally for one horse.",
    input: z.object({
      title: str(200), date: str(10).describe("YYYY-MM-DD, today or tomorrow"), time: z.string().regex(/^\d{2}:\d{2}$/).optional().describe("24-hour HH:MM"),
      horse: opt(120), repeat: z.enum(["none", "weekly", "monthly", "yearly"]).optional(),
    }),
    preview: async (a) => `Add "${a.title}" to your calendar on ${a.date}`,
    run: async (a, ctx) => {
      const h = await horseFor(a.horse);
      if (isErr(h)) return { ok: false, error: h.error };
      const date = dayOf(a.date, ctx.today);
      if (!date) return { ok: false, error: "Say the date like 2026-12-20." };
      const rule = a.repeat && a.repeat !== "none" ? `FREQ=${a.repeat.toUpperCase()}` : null;
      const r = await addCalendarItem({
        animalId: h?.id ?? null, area: "health", kind: "item", title: a.title, startsAt: zonedToUtc(date, a.time ?? null, ctx.tz),
        allDay: !a.time, repeatRule: rule,
      });
      if (!r.ok) return { ok: false, error: r.error };
      return { ok: true, summary: `Added "${a.title}" on ${date}${a.time ? ` at ${a.time}` : ""}${h ? ` for ${callName(h)}` : ""}`, result: { table: "calendar_events", id: r.id }, link: `/calendar` };
    },
    undo: (r) => deleteRow("calendar_events", r.id),
  }),

  add_expense: define({
    key: "add_expense", label: "Add an expense", area: "money", risk: "auto", reach: "private",
    describe: `Record money the member spent. kind is one of: ${EXPENSE_KINDS.join(", ")}.`,
    input: z.object({
      amount: z.number().positive().max(1_000_000).describe("Dollars"), kind: z.enum(EXPENSE_KINDS), date: opt(10), vendor: opt(120), notes: opt(500), horse: opt(120),
    }),
    preview: async (a) => `Record ${money(Math.round(a.amount * 100))} for ${a.kind}`,
    run: async (a, ctx) => {
      const h = await horseFor(a.horse);
      if (isErr(h)) return { ok: false, error: h.error };
      const date = dayOf(a.date, ctx.today) ?? ctx.today;
      const cents = Math.round(a.amount * 100);
      const r = await addExpense({ date, kind: a.kind as ExpenseKind, cents, vendor: a.vendor || null, notes: a.notes || null, horses: h ? [{ id: h.id, cents }] : [] });
      if (!r.ok) return { ok: false, error: r.error };
      return { ok: true, summary: `Recorded ${money(cents)} ${a.kind}${a.vendor ? ` at ${a.vendor}` : ""}${h ? ` for ${callName(h)}` : ""}`, result: { table: "expenses", id: r.id }, link: "/money" };
    },
    undo: async (r) => { const x = await deleteExpense(String(r.id)); return x.ok ? { ok: true } : { ok: false, error: x.error }; },
  }),

  log_ride: define({
    key: "log_ride", label: "Log a ride", area: "riding", risk: "auto", reach: "private",
    describe: `Save a ride, lesson or workout the member did. kind is one of: ${LOG_KINDS.map((k) => k[0]).join(", ")}. how_it_went is 1 (rough) to 5 (great).`,
    input: z.object({
      kind: z.enum(LOG_KINDS.map((k) => k[0]) as [string, ...string[]]), horse: opt(120), date: opt(10),
      minutes: z.number().int().min(1).max(1440).optional(), what: opt(200), how_it_went: z.number().int().min(1).max(5).optional(), notes: opt(1000),
    }),
    preview: async (a) => `Log a ${a.kind}${a.horse ? ` on ${a.horse}` : ""}`,
    run: async (a, ctx) => {
      const h = await horseFor(a.horse);
      if (isErr(h)) return { ok: false, error: h.error };
      const date = dayOf(a.date, ctx.today) ?? ctx.today;
      const r = await addLog({ animalId: h?.id ?? null, kind: a.kind, onDate: date, minutes: a.minutes ?? null, what: a.what || null, howItWent: a.how_it_went ?? null, notes: a.notes || null, clientRef: randomUUID() });
      if (!r.ok) return { ok: false, error: r.error };
      return { ok: true, summary: `Logged a ${a.kind}${a.minutes ? ` (${a.minutes} min)` : ""}${h ? ` on ${callName(h)}` : ""}, ${date}`, result: { table: "training_logs", id: r.id }, link: "/ride/log" };
    },
    undo: async (r) => { const x = await deleteLog(String(r.id)); return x.ok ? { ok: true } : { ok: false, error: x.error }; },
  }),

  add_goal: define({
    key: "add_goal", label: "Set a goal", area: "riding", risk: "auto", reach: "private",
    describe: `Set any goal the member names (riding, training, or getting something done like "all my horses in the app"); it shows on Goals and Today. kind is one of: ${GOAL_KINDS.map((k) => k[0]).join(", ")}.`,
    input: z.object({ kind: z.enum(GOAL_KINDS.map((k) => k[0]) as [string, ...string[]]), title: str(120), target: z.number().min(0).max(100000).optional(), horse: opt(120), ends_on: opt(10) }),
    preview: async (a) => `Set goal: ${a.title}`,
    run: async (a, ctx) => {
      const h = await horseFor(a.horse);
      if (isErr(h)) return { ok: false, error: h.error };
      const r = await addGoal({ animalId: h?.id ?? null, kind: a.kind as GoalKind, title: a.title, target: a.target ?? null, startsOn: ctx.today, endsOn: dayOf(a.ends_on, ctx.today) && a.ends_on ? dayOf(a.ends_on, ctx.today) : null });
      if (!r.ok) return { ok: false, error: r.error };
      return { ok: true, summary: `Set goal: ${a.title}`, result: { table: "rider_goals", id: r.id }, link: "/goals" };
    },
    undo: async (r) => { const x = await deleteGoal(String(r.id)); return x.ok ? { ok: true } : { ok: false, error: x.error }; },
  }),

  enter_show: define({
    key: "enter_show", label: "Enter a show", area: "events", risk: "confirm", reach: "sends",
    describe: "Send an entry for one of the member's horses into a class at an event (it goes to the show office, so the member must confirm). Get event_slug and class_id from find_show first.",
    input: z.object({ event_slug: z.string().regex(/^[a-z0-9-]{3,90}$/), class_id: z.string().uuid(), horse: str(120), rider_name: opt(120), start_pref: z.enum(["early", "middle", "late", "none"]).optional(), notes: opt(500) }),
    preview: async (a) => {
      const { page } = await getEventPage(a.event_slug);
      if (!page) return { error: "That event wasn't found." };
      const c = page.classes.find((x) => x.id === a.class_id);
      if (!c) return { error: "That class isn't at this event." };
      if (c.status !== "open") return { error: `Entries aren't open for ${c.name} right now. Pick a class that is open, or check with the show office.` };
      const h = await horseFor(a.horse);
      if (isErr(h)) return h;
      const fee = c.entry_fee_cents + c.office_fee_cents;
      return `Enter ${h ? callName(h) : a.horse} in ${c.name} at ${page.event.name} (${page.event.starts_on})${fee ? `, ${money(fee)} entry` : ""}`;
    },
    run: async (a) => {
      const { page } = await getEventPage(a.event_slug);
      if (!page) return { ok: false, error: "That event wasn't found." };
      const c = page.classes.find((x) => x.id === a.class_id);
      if (!c) return { ok: false, error: "That class isn't at this event." };
      const h = await horseFor(a.horse);
      if (isErr(h)) return { ok: false, error: h.error };
      const r = await enterClass({ eventId: page.event.id, classId: c.id, animalId: h?.id ?? null, horseName: h ? null : a.horse, riderName: a.rider_name || null, startPref: a.start_pref ?? "none", notes: a.notes || null });
      if (!r.ok) return { ok: false, error: r.error };
      return { ok: true, summary: `Entered ${h ? callName(h) : a.horse} in ${c.name} at ${page.event.name}. The show office has it`, result: { table: "entries", id: r.id, slug: a.event_slug }, link: `/events/${a.event_slug}` };
    },
    undo: async (r) => { const x = await changeEntry(String(r.id), { status: "scratched" }); return x.ok ? { ok: true } : { ok: false, error: x.error }; },
  }),

  post_listing: define({
    key: "post_listing", label: "Post a marketplace ad", area: "marketplace", risk: "confirm", reach: "public",
    describe: `Write and post a marketplace ad for the member (it goes public, so they must confirm). kind is one of: ${AD_KINDS.join(", ")}. price_mode: fixed, obo, call, free, adoption_fee, auction (as fits the kind). Horse ads need a photo: if there is none the ad is saved as a draft and the member adds photos.`,
    input: z.object({
      kind: z.enum(AD_KINDS), title: z.string().trim().min(3).max(120), description: opt(5000),
      price: z.number().min(0).max(10_000_000).optional().describe("Dollars"), price_mode: z.string().max(20).optional(),
      state: z.string().length(2).describe("Two-letter US state"), city: opt(60), horse: opt(120).describe("For a horse ad: one of the member's horses"),
    }),
    preview: async (a) => `Post "${a.title}"${a.price != null ? ` for ${money(Math.round(a.price * 100))}` : ""} on the marketplace`,
    run: async (a) => {
      const { userId } = await db();
      if (!userId) return { ok: false, error: "Sign in again." };
      const kind = a.kind as AdKind;
      const modes = priceModesFor(kind) as readonly string[];
      const mode = a.price_mode && modes.includes(a.price_mode) ? a.price_mode : a.price != null && modes.includes("fixed") ? "fixed" : modes.includes("call") ? "call" : modes[0] ?? "call";
      const isHorse = ["horse_sale", "horse_lease", "horse_share", "rehome", "stallion_service"].includes(kind);
      const h = isHorse ? await horseFor(a.horse) : null;
      if (isErr(h)) return { ok: false, error: h.error };
      const id = randomUUID();
      const row = {
        id, kind, status: "active" as const, title: a.title, description: a.description || null,
        price_cents: mode === "call" || mode === "free" ? null : priceToCents(String(a.price ?? "")), price_mode: mode,
        animal_id: h?.id ?? null, registry_horse_id: null, profile_id: null,
        breed: isHorse ? h?.breed ?? null : null, sex: isHorse ? h?.sex ?? null : null, color: isHorse ? h?.color ?? null : null,
        foal_year: isHorse ? h?.foalYear ?? null : null, height_hands: null, disciplines: [], sire: null, dam: null,
        city: a.city || null, state: a.state.toUpperCase(), details: {}, photos: [], video_url: null, share_records: false,
      };
      let r = await saveListing(row, true);
      let draft = false;
      if (!r.ok && /photo/i.test(r.error)) {
        r = await saveListing({ ...row, status: "draft" }, true);
        draft = true;
      }
      if (!r.ok) return { ok: false, error: r.error };
      return draft
        ? { ok: true, summary: `Saved "${a.title}" as a draft. Add a photo and tap Post to put it live`, result: { table: "listings", id, draft: true }, link: `/market/${id}/edit` }
        : { ok: true, summary: `Posted "${a.title}" on the marketplace`, result: { table: "listings", id }, link: `/market/${id}` };
    },
    undo: async (r) => {
      if (r.draft) return deleteRow("listings", r.id);
      const x = await setListingStatus(String(r.id), "withdrawn");
      return x.ok ? { ok: true } : { ok: false, error: x.error };
    },
  }),

  add_calendar_item: define({
    key: "add_calendar_item", label: "Add to the calendar", area: "calendar", risk: "auto", reach: "private",
    describe: `Put a plan on the member's calendar for one horse or several (farrier, vet, shots, show, lesson, haul). One item per horse when they name several. area is one of: ${AREA_KEYS.join(", ")}.`,
    input: z.object({
      title: str(200), date: str(10).describe("YYYY-MM-DD, today or tomorrow"), time: z.string().regex(/^\d{2}:\d{2}$/).optional().describe("24-hour HH:MM"),
      horses: z.array(str(120)).max(30).optional().describe("Horse names; leave out for a barn-wide item"), area: z.enum(AREA_KEYS).optional(),
      repeat: z.enum(["none", "weekly", "monthly", "yearly"]).optional(), notes: opt(500),
    }),
    preview: async (a) => `Put "${a.title}" on your calendar on ${a.date}${a.horses?.length ? ` for ${a.horses.join(", ")}` : ""}`,
    run: async (a, ctx) => {
      const date = dayOf(a.date, ctx.today);
      if (!date) return { ok: false, error: "Say the date like 2026-12-20, today or tomorrow." };
      const horses: (Horse | null)[] = [];
      for (const said of a.horses?.length ? a.horses : [""]) {
        const h = await horseFor(said);
        if (isErr(h)) return { ok: false, error: h.error };
        horses.push(h);
      }
      const rule = a.repeat && a.repeat !== "none" ? `FREQ=${a.repeat.toUpperCase()}` : null;
      const ids: string[] = [];
      for (const h of horses) {
        const r = await addCalendarItem({ animalId: h?.id ?? null, area: a.area ?? "health", kind: "item", title: a.title, notes: a.notes || null,
          startsAt: zonedToUtc(date, a.time ?? null, ctx.tz), allDay: !a.time, repeatRule: rule });
        if (!r.ok) { for (const id of ids) await deleteRow("calendar_events", id); return { ok: false, error: r.error }; }
        ids.push(r.id);
      }
      const who = horses.filter(Boolean).map((h) => callName(h!));
      return { ok: true, summary: `Put "${a.title}" on ${date}${a.time ? ` at ${a.time}` : ""}${who.length ? ` for ${who.join(", ")}` : ""}`, result: { table: "calendar_events", ids }, link: "/calendar" };
    },
    undo: async (r) => {
      const ids = Array.isArray(r.ids) ? (r.ids as string[]) : [];
      if (!ids.length) return { ok: false, error: "Nothing to undo." };
      for (const id of ids) { const x = await deleteRow("calendar_events", id); if (!x.ok && x.error !== ALREADY_GONE) return x; }
      return { ok: true };
    },
  }),

  move_calendar_item: define({
    key: "move_calendar_item", label: "Move a calendar item", area: "calendar", risk: "auto", reach: "private",
    describe: "Move one open item on the member's calendar (its next open date, or the date they name) to another day. Keeps the time.",
    input: z.object({ item: str(200).describe("What it is called, e.g. farrier, vet visit"), horse: opt(120), from_date: opt(10), to_date: str(10).describe("YYYY-MM-DD, today or tomorrow") }),
    preview: async (a) => `Move "${a.item}" to ${a.to_date}`,
    run: async (a, ctx) => {
      const to = dayOf(a.to_date, ctx.today);
      if (!to) return { ok: false, error: "Say the new date like 2026-12-20." };
      const hit = await itemFor(a.item, a.horse, a.from_date, ctx);
      if (isErr(hit)) return { ok: false, error: hit.error };
      const item = await getCalendarItem(hit.id);
      if (!item) return { ok: false, error: "That item has no open date left." };
      const r = await moveCalendarItem(item, to, ctx.tz);
      if (!r.ok) return { ok: false, error: r.error };
      return { ok: true, summary: `Moved "${item.title}" from ${hit.on} to ${to}`, result: { event: item.id, occurs_at: item.occursAt }, link: "/calendar" };
    },
    undo: async (r) => {
      const { sb } = await db();
      // Put the date back where it was: drop the move for that one date.
      const { error } = await sb.rpc("calendar_complete", { p_event: r.event, p_occurs_at: r.occurs_at, p_action: "move", p_move_to: r.occurs_at });
      return error ? { ok: false, error: "Undo didn't go through. Move it back on the calendar." } : { ok: true };
    },
  }),

  mark_item_done: define({
    key: "mark_item_done", label: "Mark a calendar item done", area: "calendar", risk: "auto", reach: "private",
    describe: "Mark an open item on the member's calendar done (its next open date, or the date they name). For care items this also writes it on the horse's record and books the next one, like the Done button.",
    input: z.object({ item: str(200), horse: opt(120), date: opt(10).describe("The item's date if they said") }),
    preview: async (a) => `Mark "${a.item}" done`,
    run: async (a, ctx) => {
      const hit = await itemFor(a.item, a.horse, a.date, ctx);
      if (isErr(hit)) return { ok: false, error: hit.error };
      const item = await getCalendarItem(hit.id);
      if (!item) return { ok: false, error: "That item is already done." };
      const { sb } = await db();
      const { data, error } = await sb.rpc("calendar_complete", { p_event: item.id, p_occurs_at: item.occursAt, p_action: "done" });
      if (error) return { ok: false, error: "That didn't save. Try again, or tap Done on the calendar." };
      const out = (data ?? {}) as { record_id?: string | null; next_event_id?: string | null };
      return { ok: true, summary: `Marked "${item.title}" (${hit.on}) done${out.record_id ? " and logged it on the record" : ""}`,
        result: { event: item.id, occurs_at: item.occursAt, record_id: out.record_id ?? null, next_event_id: out.next_event_id ?? null }, link: "/calendar" };
    },
    undo: async (r) => {
      const { sb } = await db();
      const { error } = await sb.rpc("calendar_complete", { p_event: r.event, p_occurs_at: r.occurs_at, p_action: "reopen" });
      if (error) return { ok: false, error: "Undo didn't go through. Reopen it on the calendar." };
      if (typeof r.record_id === "string") await deleteRow("care_records", r.record_id);
      if (typeof r.next_event_id === "string") await deleteRow("calendar_events", r.next_event_id);
      return { ok: true };
    },
  }),

  update_horse: define({
    key: "update_horse", label: "Fix a horse's details", area: "horses", risk: "auto", reach: "private",
    describe: "Change details on one of the member's own horses: barn name, breed, sex, color, foal year, sire, dam. Only fields they said.",
    input: z.object({
      horse: str(120), barn_name: opt(60), breed: opt(60), sex: z.enum(["mare", "gelding", "stallion", "filly", "colt"]).optional(), color: opt(40),
      foal_year: z.number().int().min(1950).max(2100).optional(), sire: opt(120), dam: opt(120),
    }),
    preview: async (a) => `Update ${a.horse}'s details`,
    run: async (a) => {
      const h = await horseFor(a.horse);
      if (isErr(h)) return { ok: false, error: h.error };
      if (!h) return { ok: false, error: "Say which horse." };
      const keys = ["barn_name", "breed", "sex", "color", "foal_year", "sire", "dam"] as const;
      const patch: Record<string, unknown> = {};
      for (const k of keys) if (a[k] !== undefined && a[k] !== "") patch[k] = a[k];
      if (typeof patch.breed === "string") patch.breed = normalizeBreed(patch.breed);
      if (typeof patch.barn_name === "string") patch.barn_name = splitBarnName(patch.barn_name).barn;
      if (!Object.keys(patch).length) return { ok: false, error: "Say what to change (breed, color, foal year, sire, dam...)." };
      const { sb, userId } = await db();
      const { data: before } = await sb.from("animals").select(Object.keys(patch).join(",")).eq("id", h.id).maybeSingle();
      const { data, error } = await sb.from("animals").update(patch).eq("id", h.id).eq("owner_id", userId).select("id");
      if (error || !data?.length) return { ok: false, error: "Only the horse's owner can change its details." };
      const said = Object.entries(patch).map(([k, v]) => `${k.replace("_", " ")} ${v}`).join(", ");
      return { ok: true, summary: `Updated ${callName(h)}: ${said}`, result: { id: h.id, before: before ?? {} }, link: `/horses/${h.id}` };
    },
    undo: async (r) => {
      if (typeof r.id !== "string" || !r.before || typeof r.before !== "object") return { ok: false, error: "Nothing to undo." };
      const { sb } = await db();
      const { error } = await sb.from("animals").update(r.before as Record<string, unknown>).eq("id", r.id);
      return error ? { ok: false, error: "Undo didn't go through. Change it back on the horse's page." } : { ok: true };
    },
  }),
  mark_goal_met: define({
    key: "mark_goal_met", label: "Mark a goal met", area: "riding", risk: "auto", reach: "private",
    describe: "Mark one of the member's open riding or training goals as met (done). Name it by its title words.",
    input: z.object({ goal: str(200).describe("The goal's title words, e.g. 'run a 1D'") }),
    preview: async (a) => `Mark your goal "${a.goal}" met`,
    run: async (a) => {
      const { rows, failed } = await listGoals();
      if (failed) return { ok: false, error: "Your goals could not be read right now. Try again in a minute." };
      const g = pickByWords(rows.filter((r) => !r.done_at), a.goal, "open goals");
      if (isErr(g)) return { ok: false, error: g.error };
      const r = await setGoalDone(g.id, true);
      if (!r.ok) return { ok: false, error: r.error };
      return { ok: true, summary: `Marked your goal "${g.title}" met`, result: { table: "rider_goals", id: g.id }, link: "/goals" };
    },
    undo: async (r) => {
      if (typeof r.id !== "string") return { ok: false, error: "Nothing to undo." };
      const x = await setGoalDone(r.id, false);
      return x.ok ? { ok: true } : { ok: false, error: "Undo didn't go through. Reopen it on the Goals page." };
    },
  }),

  save_market_search: define({
    key: "save_market_search", label: "Save a marketplace search", area: "marketplace", risk: "auto", reach: "private",
    describe: `Save a marketplace search for the member so they see new matching ads (private to them). kind is one of: ${AD_KINDS.join(", ")}. Fill only what they said.`,
    input: z.object({
      kind: z.enum(AD_KINDS).optional(), words: opt(80).describe("Search words, e.g. 'barrel horse'"), breed: opt(40), discipline: opt(40),
      state: z.string().length(2).optional().describe("Two-letter US state"), min_price: z.number().min(0).max(10_000_000).optional(), max_price: z.number().min(0).max(10_000_000).optional(),
      max_age: z.number().int().min(0).max(40).optional(),
    }),
    preview: async (a) => `Save the search "${describeFilters(parseFilters({ kind: a.kind, q: a.words, breed: a.breed, discipline: a.discipline, state: a.state, min: a.min_price?.toString(), max: a.max_price?.toString(), max_age: a.max_age?.toString() }))}"`,
    run: async (a) => {
      const f = parseFilters({ kind: a.kind, q: a.words, breed: a.breed, discipline: a.discipline, state: a.state,
        min: a.min_price != null ? String(Math.round(a.min_price)) : undefined, max: a.max_price != null ? String(Math.round(a.max_price)) : undefined,
        max_age: a.max_age != null ? String(a.max_age) : undefined });
      const label = describeFilters(f);
      const r = await addAlert(label, alertFilters(f));
      if (!r.ok) return { ok: false, error: r.error };
      return { ok: true, summary: `Saved the search "${label}". New matching ads show under Saved searches`, result: { table: "listing_alerts", id: r.data }, link: "/market/saved" };
    },
    undo: async (r) => {
      if (typeof r.id !== "string") return { ok: false, error: "Nothing to undo." };
      const x = await removeAlert(r.id);
      return x.ok ? { ok: true } : { ok: false, error: "Undo didn't go through. Remove it under Saved searches." };
    },
  }),

  set_ad_status: define({
    key: "set_ad_status", label: "Pause, mark sold or relist an ad", area: "marketplace", risk: "confirm", reach: "public",
    describe: "Change one of the member's own marketplace ads: sold, pending (sale pending), withdrawn (take it down) or active (put it back up). Public, so the member taps Confirm. Name the ad by its title words.",
    input: z.object({ ad: str(200).describe("The ad's title words"), status: z.enum(["active", "pending", "sold", "withdrawn"]) }),
    preview: async (a) => {
      const { rows, state } = await myListings();
      if (state !== "ok") return { error: "Your ads could not be read right now. Try again in a minute." };
      const ad = pickByWords(rows, a.ad, "ads");
      if (isErr(ad)) return ad;
      return `Change your ad "${ad.title}" from ${STATUS_LABEL[ad.status as ListingStatus]} to ${STATUS_LABEL[a.status as ListingStatus]}`;
    },
    run: async (a) => {
      const { rows, state } = await myListings();
      if (state !== "ok") return { ok: false, error: "Your ads could not be read right now. Try again in a minute." };
      const ad = pickByWords(rows, a.ad, "ads");
      if (isErr(ad)) return { ok: false, error: ad.error };
      const from = ad.status as ListingStatus;
      const to = a.status as ListingStatus;
      if (from === to) return { ok: false, error: `"${ad.title}" is already ${STATUS_LABEL[to]}.` };
      if (!nextStatuses(from).includes(to)) return { ok: false, error: `An ad that is ${STATUS_LABEL[from]} can't go straight to ${STATUS_LABEL[to]}. Open it under My ads.` };
      const r = await setListingStatus(ad.id, to);
      if (!r.ok) return { ok: false, error: r.error };
      return { ok: true, summary: `Your ad "${ad.title}" is now ${STATUS_LABEL[to]}`, result: { table: "listings", id: ad.id, from }, link: `/market/${ad.id}` };
    },
    undo: async (r) => {
      if (typeof r.id !== "string" || typeof r.from !== "string") return { ok: false, error: "Nothing to undo." };
      const x = await setListingStatus(r.id, r.from as ListingStatus);
      return x.ok ? { ok: true } : { ok: false, error: "Undo didn't go through. Change it back under My ads." };
    },
  }),
  add_training_plan: define({
    key: "add_training_plan", label: "Build a training plan", area: "riding", risk: "auto", reach: "private",
    describe: "Save a training plan for the member (private): a title, optional goal and horse, a start date, how many weeks, and the exercises by day of the week (1 = first day of the week ... 7). Use the member's own exercises; if they ask you to make one up, keep it short and plain.",
    input: z.object({
      title: str(120), goal: opt(300), horse: opt(120).describe("The horse's name, if the plan is for one horse"),
      starts_on: opt(10).describe("YYYY-MM-DD, or today / tomorrow. Default today"), weeks: z.number().int().min(1).max(26).default(4),
      items: z.array(z.object({ day: z.number().int().min(1).max(7), exercise: str(120), minutes: z.number().int().min(1).max(300), note: opt(200) })).min(1).max(40),
    }),
    preview: async (a) => `Save the training plan "${a.title}" (${a.weeks} weeks, ${a.items.length} exercise${a.items.length === 1 ? "" : "s"} a week)`,
    run: async (a, ctx) => {
      const h = await horseFor(a.horse);
      if (isErr(h)) return { ok: false, error: h.error };
      const startsOn = a.starts_on ? dayOf(a.starts_on, ctx.today) : ctx.today;
      if (!startsOn) return { ok: false, error: `"${a.starts_on}" isn't a date I can read. Say it like 2027-01-05.` };
      const r = await addPlan({ animalId: h?.id ?? null, title: a.title, goal: a.goal || null, startsOn, weeks: a.weeks,
        items: a.items.map((i) => ({ day: i.day, exercise: i.exercise, minutes: i.minutes, ...(i.note ? { note: i.note } : {}) })) });
      if (!r.ok) return { ok: false, error: r.error };
      return { ok: true, summary: `Saved the training plan "${a.title}"${h ? ` for ${callName(h)}` : ""}, starting ${startsOn}`, result: { table: "training_plans", id: r.id }, link: `/ride/plans/${r.id}` };
    },
    undo: async (r) => {
      if (typeof r.id !== "string") return { ok: false, error: "Nothing to undo." };
      const x = await deleteTrainingPlan(r.id);
      return x.ok ? { ok: true } : { ok: false, error: "Undo didn't go through. Delete it on the Training plans page." };
    },
  }),

  add_stock: define({
    key: "add_stock", label: "Add a head of stock", area: "stock", risk: "auto", reach: "private",
    describe: `Add one head of cattle or other stock to the member's own stock list (private), by its tag or name. kind is one of: ${STOCK_KINDS.map((k) => k[0]).join(", ")}. use_for is one of: ${STOCK_USES.map((k) => k[0]).join(", ")}. sex is one of: ${STOCK_SEXES.map((k) => k[0]).join(", ")}.`,
    input: z.object({
      tag: str(40).describe("Ear tag number or name"), kind: z.enum(STOCK_KINDS.map((k) => k[0]) as [string, ...string[]]).default("cattle"),
      kind_other: opt(40).describe("What it is, when kind is other"), use_for: z.enum(STOCK_USES.map((k) => k[0]) as [string, ...string[]]).optional(),
      sex: z.enum(STOCK_SEXES.map((k) => k[0]) as [string, ...string[]]).optional(), born_on: opt(10).describe("YYYY-MM-DD if known"),
      color: opt(40), weight_lb: z.number().int().min(1).max(4000).optional(), notes: opt(500),
      max_runs_per_day: z.number().int().min(1).max(50).optional().describe("Only if the member said a limit"),
    }),
    preview: async (a) => `Add ${a.kind === "other" && a.kind_other ? a.kind_other : a.kind} #${a.tag} to your stock`,
    run: async (a, ctx) => {
      const { rows, state } = await listStock();
      if (state === "error") return { ok: false, error: "Your stock list could not be read right now. Try again in a minute." };
      if (rows.some((s) => s.tag.toLowerCase() === a.tag.toLowerCase() && s.status !== "sold" && s.status !== "died"))
        return { ok: false, error: `Tag ${a.tag} is already on your stock list.` };
      const born = a.born_on ? dayOf(a.born_on, ctx.today) : null;
      const r = await addStock({ tag: a.tag, kind: a.kind, kind_other: a.kind === "other" ? a.kind_other || null : null, use_for: a.use_for ?? null,
        sex: a.sex ?? null, born_on: born, color: a.color || null, weight_lb: a.weight_lb ?? null, notes: a.notes || null,
        max_runs_per_day: a.max_runs_per_day ?? 10, for_sale: false });
      if (!r.ok) return { ok: false, error: r.error };
      return { ok: true, summary: `Added ${a.kind === "other" && a.kind_other ? a.kind_other : a.kind} #${a.tag} to your stock`, result: { table: "stock_animals", id: r.id }, link: `/stock/${r.id}` };
    },
    undo: async (r) => {
      if (typeof r.id !== "string") return { ok: false, error: "Nothing to undo." };
      const x = await deleteStock(r.id);
      return x.ok ? { ok: true } : { ok: false, error: "Undo didn't go through. Remove it on the Stock page." };
    },
  }),

  log_stock_use: define({
    key: "log_stock_use", label: "Log stock use", area: "stock", risk: "auto", reach: "private",
    describe: "Log how many runs one head of the member's stock was used on a day (roping, cutting, practice). Name it by its tag.",
    input: z.object({
      tag: str(40).describe("The animal's ear tag or name"), runs: z.number().int().min(1).max(100),
      date: opt(10).describe("YYYY-MM-DD, or today / yesterday. Default today"), what: opt(80).describe("What it was used for, e.g. team roping practice"), notes: opt(500),
    }),
    preview: async (a) => `Log ${a.runs} run${a.runs === 1 ? "" : "s"} for #${a.tag}`,
    run: async (a, ctx) => {
      const { rows, state } = await listStock();
      if (state === "error") return { ok: false, error: "Your stock list could not be read right now. Try again in a minute." };
      const hits = rows.filter((s) => s.tag.toLowerCase() === a.tag.trim().replace(/^#/, "").toLowerCase());
      if (!hits.length) return { ok: false, error: `Tag ${a.tag} isn't on your stock list. Add it first.` };
      if (hits.length > 1) return { ok: false, error: `More than one of your stock has tag ${a.tag}. Log it on its page.` };
      const on = a.date ? dayOf(a.date, ctx.today) : ctx.today;
      if (!on) return { ok: false, error: `"${a.date}" isn't a date I can read.` };
      const stock = hits[0];
      if (!stock) return { ok: false, error: `Tag ${a.tag} isn't on your stock list. Add it first.` };
      const r = await addUse({ stockId: stock.id, usedOn: on, runs: a.runs, what: a.what || null, notes: a.notes || null });
      if (!r.ok) return { ok: false, error: r.error };
      return { ok: true, summary: `Logged ${a.runs} run${a.runs === 1 ? "" : "s"} for #${stock.tag} on ${on}`, result: { table: "stock_use_log", id: r.id }, link: `/stock/${stock.id}` };
    },
    undo: async (r) => {
      if (typeof r.id !== "string") return { ok: false, error: "Nothing to undo." };
      const x = await deleteStockRow("stock_use_log", r.id);
      return x.ok ? { ok: true } : { ok: false, error: "Undo didn't go through. Remove it on the animal's page." };
    },
  }),
} satisfies Record<string, AnyAgentAction>;

export type AgentKey = keyof typeof AGENT_ACTIONS;
export const isAgentKey = (k: string): k is AgentKey => k in AGENT_ACTIONS;
