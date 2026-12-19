"use server";
import { revalidatePath } from "next/cache";
import { addDays, isYmd, todayIn } from "@/lib/care-dates";
import { getHorse } from "@/lib/data/care";
import { addUse, deleteUse, removeLimits, setLimits } from "@/lib/data/riding";
import { getTz } from "@core/config/tz";
import type { Limits } from "@/lib/workload";

// Lesson horses: limits per horse, and each ride or lesson logged against them.
export type ActionResult = { ok: boolean; message: string; id?: string };
const str = (f: FormData, k: string, max = 120) => String(f.get(k) ?? "").trim().slice(0, max);
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const refresh = () => { revalidatePath("/lesson-horses"); revalidatePath("/goals"); revalidatePath("/today"); };

function intOrNull(v: string, max: number): number | null | "bad" {
  if (!v) return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > max) return "bad";
  return n;
}

export async function saveLimitsAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  try {
    const horse = str(f, "horse", 40);
    if (!isUuid(horse)) return { ok: false, message: "Pick a horse." };
    const h = await getHorse(horse);
    if (!h) return { ok: false, message: "That horse isn't on your list." };
    const vals = { ridesDay: intOrNull(str(f, "ridesDay", 4), 50), minutesDay: intOrNull(str(f, "minutesDay", 5), 1440), ridesWeek: intOrNull(str(f, "ridesWeek", 4), 300), minutesWeek: intOrNull(str(f, "minutesWeek", 6), 10080) };
    if (Object.values(vals).includes("bad")) return { ok: false, message: "Limits are whole numbers of 1 or more, or leave them empty." };
    const l = vals as Limits;
    if (Object.values(l).every((v) => v == null)) return { ok: false, message: "Set at least one limit, for example 3 rides a day." };
    const r = await setLimits(horse, l, str(f, "note", 300) || null);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: `Limits saved for ${h.barnName || h.name}.`, id: horse };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function removeLimitsAction(horse: string): Promise<ActionResult> {
  try {
    if (!isUuid(horse)) return { ok: false, message: "Pick a horse." };
    const r = await removeLimits(horse);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: "No longer tracked as a lesson horse. Past rides are kept." };
  } catch { return { ok: false, message: OFFLINE }; }
}

const KINDS = ["lesson", "ride", "training", "other"];
export async function logUseAction(u: { horse: string; on: string; kind: string; minutes: number | null; rider: string | null; note: string | null }): Promise<ActionResult> {
  try {
    const today = todayIn(await getTz());
    if (!isUuid(u.horse) || !(await getHorse(u.horse))) return { ok: false, message: "That horse isn't on your list." };
    if (!isYmd(u.on) || u.on > addDays(today, 1)) return { ok: false, message: "Pick a day that has already happened." };
    if (!KINDS.includes(u.kind)) return { ok: false, message: "Pick lesson, ride, training or other." };
    if (u.minutes != null && !(Number.isInteger(u.minutes) && u.minutes >= 1 && u.minutes <= 600)) return { ok: false, message: "Minutes are between 1 and 600." };
    const r = await addUse({ animalId: u.horse, on: u.on, kind: u.kind, minutes: u.minutes, rider: u.rider?.trim().slice(0, 80) || null, note: u.note?.trim().slice(0, 300) || null });
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: "Logged.", id: r.id };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function deleteUseAction(id: string): Promise<ActionResult> {
  try {
    if (!isUuid(id)) return { ok: false, message: "That ride is gone." };
    const r = await deleteUse(id);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: "Removed." };
  } catch { return { ok: false, message: OFFLINE }; }
}
