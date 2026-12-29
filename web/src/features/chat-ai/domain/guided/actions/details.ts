// What a waiting card will save, line by line, so the member checks every detail before the yes.
import { longDate } from "../../../../../../lib/care-dates.ts";
import { dayOf } from "../../agent-policy.ts";
import type { Args } from "./types.ts";

/** Codes no member reads. The card's own line names the show and the class. */
const UNSAID = new Set(["event_slug", "class_id"]);
const NAMES: Record<string, string> = {
  horse: "Horse", horses: "Horses", kind: "Kind", date: "Day", to_date: "New day", from_date: "Day now", ends_on: "By", starts_on: "Starts", born_on: "Born", time: "Time",
  title: "Title", what: "What", notes: "Notes", note: "Notes", findings: "Notes", product: "Product", dose: "Dose", given_by: "By", cost: "Cost", amount: "Amount", vendor: "Paid to",
  next_in_weeks: "Next one due, in weeks", minutes: "Minutes", how_it_went: "How it went, 1 to 5", temp_f: "Temperature (F)", pulse: "Pulse", resp: "Breaths a minute", weight_lb: "Weight (lb)", bcs: "Body score",
  tag: "Tag", runs: "Runs", max_runs_per_day: "Most runs a day", use_for: "Used for", goal: "Goal", target: "Target", item: "Calendar item", repeat: "Repeats", ad: "Ad", status: "New status",
  about: "About text (it replaces what is there now)", last_seen_at: "Last seen at", stolen: "Stolen", details: "Details", for: "For", days: "Days it stays open", parts: "Shows", weeks: "Weeks",
  min_price: "Lowest price", max_price: "Highest price", max_age: "Oldest age", price: "Price", price_mode: "Price is", description: "Description", items: "Each week",
};
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONEY = new Set(["amount", "cost", "price", "min_price", "max_price"]);
const CODES = new Set(["kind", "sex", "use_for", "status", "repeat", "price_mode", "start_pref", "parts", "area"]);
const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const CENTS = 2;

const label = (key: string) => NAMES[key] ?? key.charAt(0).toUpperCase() + key.slice(1).replaceAll("_", " ");

function plain(key: string, value: unknown): string {
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (MONEY.has(key)) return `$${Number(value).toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(value) ? 0 : CENTS })}`;
  const text = String(value);
  if (DAY.test(text)) return longDate(text);
  return CODES.has(key) ? text.replaceAll("_", " ") : text;
}

type Exercise = { day: number; exercise: string; minutes: number; note?: string };
const exercise = (x: Exercise) => `${WEEK[x.day - 1] ?? `day ${x.day}`}: ${x.exercise}, ${x.minutes} minutes${x.note ? ` (${x.note})` : ""}`;

/** One line for every detail. Nothing that will be saved is left out. `assumed`: the day nobody said, so the member sees it was filled in. */
export function detailsOf(args: Args, assumed: string | null = null): string[] {
  const given = Object.entries(args).filter(([key, value]) => !UNSAID.has(key) && value !== undefined && value !== null && value !== "");
  return given.map(([key, value]) => {
    if (key === "items" && Array.isArray(value)) return `${label(key)}: ${(value as Exercise[]).map(exercise).join("; ")}`;
    if (key === assumed) return `${label(key)}: ${plain(key, value)} (today, because you didn't say a day)`;
    return `${label(key)}: ${Array.isArray(value) ? value.map((v) => plain(key, v)).join(", ") : plain(key, value)}`;
  });
}

/** The detail that holds the day, for each action that means today when no day was said.
 *  A goal starts, and a shared card counts its days, from the yes itself, so those two are left alone. */
const DAY_FIELD: Record<string, string> = {
  log_care: "date", log_vitals: "date", log_ride: "date", add_expense: "date", log_stock_use: "date", add_milestone: "date", add_training_plan: "starts_on", report_horse_missing: "date",
};
/** The day field a card will fill with today, because the message gave none. */
export const assumedDay = (key: string, args: Args): string | null => (DAY_FIELD[key] && !args[DAY_FIELD[key]!] ? DAY_FIELD[key]! : null);
const DAYS = ["date", "to_date", "from_date", "ends_on", "starts_on", "born_on"];
/** A card may be tapped tomorrow, so "today" and "tomorrow" are written down as the days they were when said. */
export function pinDay(key: string, args: Args, today: string): Args {
  const field = assumedDay(key, args), all = field ? { ...args, [field]: today } : args;
  return Object.fromEntries(Object.entries(all).map(([name, value]) => [name, DAYS.includes(name) && typeof value === "string" && value ? dayOf(value, today) ?? value : value]));
}
