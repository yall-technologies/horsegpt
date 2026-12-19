import { money } from "./money";

// ---------- Names, dates, money ----------

export function normName(s: string): string {
  return s.toUpperCase().replace(/\s+\d{2}IBR\b/, "").replace(/[^A-Z0-9 ]/g, "").replace(/\s+/g, " ").trim();
}
