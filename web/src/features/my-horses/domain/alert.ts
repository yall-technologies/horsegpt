import { TEXT } from "../config/limits.ts";

export type AlertKind = "missing" | "stolen";
export type HorseAlert = { kind: AlertKind; seen_on: string; place: string; details: string | null };
export type OpenAlert = HorseAlert & {
  animal_id: string; name: string; barn_name: string | null; breed: string | null; sex: string | null; color: string | null; markings: string | null; token: string | null; photo: string | null; created_at: string;
};
export const ALERT: [AlertKind, string][] = [["missing", "Missing"], ["stolen", "Stolen"]];
export const alertWord = (kind: AlertKind) => (kind === "stolen" ? "Stolen" : "Missing");

/** Reads the missing horse form. The day can't be ahead of today where the member is. */
export function readAlert(form: FormData, today: string): { ok: true; values: HorseAlert } | { ok: false; message: string } {
  const text = (key: string, max: number) => String(form.get(key) ?? "").trim().slice(0, max);
  const place = text("place", TEXT.seenAt);
  const seen = text("seen", TEXT.place);
  if (place.length < 2) return { ok: false, message: "Say where the horse was last seen." };
  if (!seen || Number.isNaN(Date.parse(seen)) || seen > today) return { ok: false, message: "Pick the day the horse was last seen. It can't be in the future." };
  return { ok: true, values: { kind: form.get("kind") === "stolen" ? "stolen" : "missing", seen_on: seen, place, details: text("details", TEXT.alert) || null } };
}
