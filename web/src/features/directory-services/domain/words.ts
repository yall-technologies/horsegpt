// The directory's own words for what the database keeps as short keys.
import type { Accepting, BizService, JobStage, ReplySpeed } from "./types";
import { priceText } from "@/lib/booking-core";

type Tone = "ok" | "warn" | "neutral" | "teal" | "danger";
export const ACCEPTING: Record<Accepting, { label: string; tone: Tone }> = {
  yes: { label: "Taking clients", tone: "ok" }, waitlist: { label: "Waiting list", tone: "warn" }, no: { label: "Not taking clients", tone: "neutral" },
};
export const REPLY: Record<ReplySpeed, string> = { hour: "Usually answers within an hour", hours: "Usually answers within a few hours", day: "Usually answers within a day" };
export const STAGE: Record<JobStage, { label: string; tone: Tone }> = {
  yes: { label: "Said yes", tone: "teal" }, set: { label: "Day set", tone: "teal" }, doing: { label: "In progress", tone: "warn" }, done: { label: "Done, not paid", tone: "warn" }, paid: { label: "Paid", tone: "ok" }, off: { label: "Called off", tone: "neutral" },
};
export const QUOTE_STATE = { sent: "Waiting for an answer", accepted: "Accepted", declined: "Not taken", withdrawn: "Taken back" } as const;
export const FACTS: [string, string][] = [["phone", "Phone"], ["email", "Email"], ["address", "Address"], ["map", "Map"], ["people", "People"], ["rating", "Google rating"], ["description", "Description"], ["links", "Social links"]];
export const FIXES: [string, string][] = [["phone", "Phone"], ["email", "Email"], ["website", "Website"], ["address", "Address"], ["hours", "Hours"], ["name", "Name"], ["city", "Town"], ["state", "State"], ["closed", "It's closed for good"], ["other", "Something else"]];
export const FLAG_REASONS: [string, string][] = [["fake", "It looks fake"], ["rude", "It's rude or threatening"], ["private", "It gives out private details"], ["wrong_business", "It's about another business"], ["other", "Something else"]];
export const labelOf = (list: [string, string][], key: string): string => list.find(([k]) => k === key)?.[1] ?? key;

export const starsText = (stars: number | null, reviews: number): string | null =>
  stars === null || reviews === 0 ? null : `${Number(stars).toFixed(1)} stars from ${reviews} ${reviews === 1 ? "review" : "reviews"}`;

/** "$50 to $80 per horse", or nothing when no price was given. */
export function rateText(s: Pick<BizService, "price_cents" | "price_to_cents" | "unit">, unitLabel: (key: string) => string): string | null {
  const from = priceText(s.price_cents);
  if (!from) return null;
  const to = s.price_to_cents !== null && s.price_to_cents > (s.price_cents ?? 0) ? ` to ${priceText(s.price_to_cents)}` : "";
  return `${from}${to}${s.unit ? ` ${unitLabel(s.unit)}` : ""}`;
}
/** A calendar day the database wrote as 2026-12-31, never shifted by a time zone. */
export function dayText(day: string | null | undefined): string {
  if (!day) return "";
  return new Date(`${day.slice(0, "2026-12-31".length)}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" });
}
export const today = (): string => new Date().toISOString().slice(0, "2026-12-31".length);
export const placeText = (p: { city?: string | null; state?: string | null }): string => [p.city, p.state].filter(Boolean).join(", ");
