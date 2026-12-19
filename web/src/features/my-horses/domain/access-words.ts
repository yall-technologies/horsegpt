// Plain words for access levels and lent cards (S12, S22). No imports, so unit tests can load it directly.
export const GIVE_LEVELS = ["view", "add_records", "edit"] as const;
export type GiveLevel = (typeof GIVE_LEVELS)[number];
const LEVEL_WORDS: Record<string, string> = { view: "Can view", add_records: "Can add records", edit: "Can edit", owner: "Owner" };
export const levelLabel = (level: string | null | undefined) => LEVEL_WORDS[level ?? ""] ?? "Can view";
export const isGiveLevel = (s: unknown): s is GiveLevel => typeof s === "string" && (GIVE_LEVELS as readonly string[]).includes(s);

// What a lent card can show besides the horse itself (name, breed, colour and markings always show).
export const LENT_SHOWS: readonly (readonly [string, string])[] = [
  ["place", "Where the horse lives"], ["papers", "Registration number"], ["contact", "A phone number to call"], ["notes", "A note for them"],
];
export function lentShows(picked: readonly unknown[]): string[] {
  const ok = new Set(LENT_SHOWS.map(([k]) => k));
  return [...new Set(picked.map(String).filter((k) => ok.has(k)))];
}

const DAY_MS = 86_400_000;
// "Ends in 3 days", "Ends today", "Ended Dec 21".
export function endsWords(endsAt: string, endedAt: string | null, now: Date): string {
  const end = new Date(endedAt ?? endsAt);
  if (endedAt || end.getTime() <= now.getTime()) return `Ended ${end.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}`;
  const days = Math.floor((end.getTime() - now.getTime()) / DAY_MS);
  return days < 1 ? "Ends today" : `Ends in ${days} ${days === 1 ? "day" : "days"}`;
}

// A whole number of days from a form, or null when empty or not a number in range.
export function dayCount(raw: unknown, most: number): number | null {
  const n = Number(String(raw ?? "").trim());
  return Number.isInteger(n) && n >= 1 && n <= most ? n : null;
}

// Form limits for S12 (the database checks the same).
export const WHO_MAX = 80;
export const LENT_NOTE_MAX = 1000;
export const PHONE_MAX = 25;
