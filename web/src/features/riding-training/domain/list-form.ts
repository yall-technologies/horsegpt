// Turns the Admin editor's form fields into an entry's details. Lists with a few simple fields get inputs; the rest a JSON box.
import type { RideList } from "./ride-lists.ts";

export const SIMPLE_LISTS: readonly RideList[] = ["badge", "level", "gait_band", "trail_word", "goal_type"];
type Obj = Record<string, unknown>;
const words = (s: string) => s.split(",").map((w) => w.trim()).filter(Boolean);
const number = (s: string) => (s.trim() === "" ? undefined : Number(s));

export function detailFromForm(list: RideList, get: (name: string) => string): { ok: true; detail: unknown } | { ok: false; message: string } {
  if (!SIMPLE_LISTS.includes(list)) {
    try {
      return { ok: true, detail: JSON.parse(get("json").trim() || "{}") as unknown };
    } catch {
      return { ok: false, message: "The details box isn't valid JSON. Check the quotes, commas and brackets." };
    }
  }
  const d: Obj = {};
  if (list === "badge") Object.assign(d, { measure: get("measure"), at: number(get("at")), how: get("how").trim() });
  if (list === "level") d.at = number(get("at"));
  if (list === "trail_word") d.warn = get("warn") === "on";
  if (list === "goal_type") {
    Object.assign(d, { app: get("app"), words: words(get("words")) });
    if (get("subject")) d.subject = get("subject");
  }
  if (list === "gait_band") {
    for (const g of ["stand", "walk", "trot", "canter"]) d[g] = number(get(g));
    if (words(get("words")).length) d.words = words(get("words"));
  }
  return { ok: true, detail: d };
}
