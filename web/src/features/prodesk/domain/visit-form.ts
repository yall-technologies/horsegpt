import { dollarsToCents } from "@/lib/booking-core";
import type { VisitFields } from "./visit-item";

/** Reads the visit sheet's boxes into the exact keys the database reads, or says what is wrong. */
export function visitFields(f: FormData): VisitFields | string {
  const word = (k: string) => String(f.get(k) ?? "").trim();
  const charge = dollarsToCents(word("charge"));
  if (!word("horse_id")) return "Pick the horse.";
  if (!word("visited_on")) return "Pick the day.";
  if (charge === "bad") return "Type the price like 90 or 90.50.";
  return {
    horse_id: word("horse_id"), visited_on: word("visited_on"), stop_id: word("stop_id") || null,
    owner_said: word("owner_said"), found: word("found"), means: word("means"), plan: word("plan"),
    work: f.getAll("work").map(String), charge_cents: charge, next_on: word("next_on"),
  };
}
