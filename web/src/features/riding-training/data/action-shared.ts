import "server-only";
// Form reading and page refresh shared by the riding actions (not an action file: it exports plain values).
import { revalidatePath } from "next/cache";
import { callName, getHorse } from "@/lib/data/care";
import { parseMoney } from "@/lib/csv-results";
import { CLIENT_CHARS } from "../config/limits";

const MAX_RATE_DOLLARS = 100000;

export type FormResult = { ok: boolean; message: string; id?: string } | null;

export const NO_SIGNAL = "No signal, or the server didn't answer. Nothing was saved: try again when you're back online.";
export const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
export const uuidOrNull = (s: string) => (/^[0-9a-f-]{36}$/i.test(s) ? s : null);

export function refresh() {
  for (const p of ["/ride", "/ride/routes", "/ride/progress", "/ride/goals", "/ride/plans", "/ride/fitness"]) revalidatePath(p);
  revalidatePath("/ride/[id]", "page");
  revalidatePath("/ride/plans/[id]", "page");
}

export async function checkHorse(raw: string): Promise<{ ok: true; id: string | null; name: string | null } | { ok: false; message: string }> {
  const id = uuidOrNull(raw);
  if (!raw || !id) return { ok: true, id: null, name: null };
  const h = await getHorse(id);
  if (!h) return { ok: false, message: "That horse isn't on your list." };
  return { ok: true, id, name: callName(h) };
}

export type Billing = { ridingFor: string | null; rateCents: number | null; ratePer: "ride" | "hour" | null; billable: boolean };
export function readBilling(get: (k: string) => string): { ok: true; v: Billing } | { ok: false; message: string } {
  const billable = get("billable") === "on";
  const ridingFor = get("ridingFor").trim().slice(0, CLIENT_CHARS) || null;
  if (!billable) return { ok: true, v: { ridingFor, rateCents: null, ratePer: null, billable: false } };
  const raw = get("rate").trim();
  let rateCents: number | null = null;
  if (raw) {
    const n = parseMoney(raw);
    if (n == null || Number.isNaN(n) || n < 0 || n > MAX_RATE_DOLLARS) return { ok: false, message: "Enter your rate as a number, like 45 or 45.50." };
    rateCents = Math.round(n * 100);
  }
  return { ok: true, v: { ridingFor, rateCents, ratePer: get("ratePer") === "hour" ? "hour" : "ride", billable: true } };
}
