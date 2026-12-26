// What one person won and what has been handed to them, as the screens and files name it.
export type PayLine = { payout: string; role: string; class: string | null; division: string | null; place: number | null; horse: string | null; cents: number | string; rework?: boolean };
export type Due = { payee_key: string; payee_name: string | null; payee_profile_id: string | null; won_cents: number | string; paid_cents: number | string; due_cents: number | string; lines: PayLine[] };
export type PayCheck = {
  id: string; payee_key: string; payee_name: string; amount_cents: number | string; method: string; check_no: string | null;
  status: string; paid_at: string; void_reason: string | null;
};

export const PAY_METHODS = [["check", "Check"], ["cash", "Cash"], ["other", "Other"]] as const;
const ROLES: Record<string, string> = { rider: "Rider", owner: "Owner", breeder: "Breeder", stallion_owner: "Stallion owner", nominator: "Nominator", slot_holder: "Slot holder" };
export const roleWords = (role: string) => ROLES[role] ?? "Other";
export const methodWords = (method: string) => PAY_METHODS.find(([k]) => k === method)?.[1] ?? "Other";

export function checkState(c: Pick<PayCheck, "status" | "method">): string {
  if (c.status === "void") return "Voided";
  if (c.status === "paid") return "Handed over, not cashed";
  return c.method === "cash" ? "Paid in cash" : "Cashed";
}

const DAY_MS = 86_400_000;
/** True when a check was handed over more than `days` ago and still isn't cashed. */
export const waitingTooLong = (c: Pick<PayCheck, "status" | "paid_at">, days: number, now: number) => c.status === "paid" && now - Date.parse(c.paid_at) > days * DAY_MS;

/** "Open 4D 1D, place 2" for each thing a person won. */
export const wonFor = (l: PayLine) => [[l.class, l.division].filter(Boolean).join(" "), l.place ? `place ${l.place}` : ""].filter(Boolean).join(", ");

/** Classes that changed after their money was worked out. Nobody is paid from them until they are worked out again. */
export const classesToRework = (d: Pick<Due, "lines">) => [...new Set(d.lines.filter((l) => l.rework).map((l) => l.class ?? "a class"))];
/** A typed name with no page behind it that won on more than one horse: it could be two people. */
export const maybeTwoPeople = (d: Pick<Due, "lines" | "payee_name" | "payee_profile_id">) =>
  !!d.payee_name && !d.payee_profile_id && new Set(d.lines.map((l) => l.horse?.trim().toLowerCase()).filter(Boolean)).size > 1;
