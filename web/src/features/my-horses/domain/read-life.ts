import { TEXT } from "../config/limits.ts";
import { LIFE, type Life, type LifeStatus } from "./life-words.ts";

/** Reads the "about this horse" form. A date is only kept for a horse that retired or died. */
export function readLife(form: FormData, today: string): { ok: true; values: Life } | { ok: false; message: string } {
  const text = (key: string) => String(form.get(key) ?? "").trim().slice(0, TEXT.story) || null;
  const status: LifeStatus = LIFE.find(([k]) => k === form.get("status"))?.[0] ?? "active";
  const typed = String(form.get("since") ?? "").trim();
  if (status !== "active" && typed && (Number.isNaN(Date.parse(typed)) || typed > today)) return { ok: false, message: "Pick a date that isn't in the future." };
  return { ok: true, values: { status, since: status === "active" ? null : typed || null, about: text("about"), tribute: text("tribute") } };
}
