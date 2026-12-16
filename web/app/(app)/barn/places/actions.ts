"use server";
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/app/(app)/barn/actions";
import { PLACE_KINDS } from "@/lib/barn-shared";
import { FLAGS, clampRect } from "@/lib/barn-map";
import { isYmd } from "@/lib/care-dates";
import { barnOf } from "@/lib/data/barn";
import { savePlaceFull, savePlaceRect, saveHorseFlags } from "@/lib/data/barn-deep";

const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const intOrNull = (s: string) => (s === "" || !Number.isFinite(Number(s)) ? null : Number(s));
const refresh = () => { for (const p of ["/barn", "/barn/places", "/today"]) revalidatePath(p); };
const bad = (message: string): ActionResult => ({ ok: false, message });

export async function placeAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  try {
    const barn = await barnOf();
    if (!barn) return bad("Make a farm page first (Profiles), then this works for your barn.");
    const name = str(f, "name", 60), kind = str(f, "kind", 20), cap = intOrNull(str(f, "capacity", 5)), rest = intOrNull(str(f, "rest", 3));
    if (!name) return bad("Give the place a name, for example \"Stall 4\" or \"North pasture\".");
    if (!(PLACE_KINDS as readonly string[]).includes(kind)) return bad("Pick what kind of place it is.");
    if (cap != null && (!Number.isInteger(cap) || cap < 1 || cap > 500)) return bad("Room for how many: a whole number from 1 to 500, or leave it empty.");
    if (rest != null && (!Number.isInteger(rest) || rest < 1 || rest > 365)) return bad("Rest days: a whole number from 1 to 365, or leave it empty.");
    const id = str(f, "id", 40);
    const r = await savePlaceFull(barn, id || null, { name, kind, capacity: cap, notes: str(f, "notes", 900) || null, restDays: rest });
    if (!r.ok) return bad(r.error);
    refresh();
    return { ok: true, message: id ? `Saved changes to "${name}".` : `Added "${name}".`, id: r.id };
  } catch { return bad(OFFLINE); }
}
/** Save where a place sits on the barn map. */
export async function placeRectAction(id: string, x: number, y: number, w: number, h: number): Promise<ActionResult> {
  try {
    if (!isUuid(id) || ![x, y, w, h].every(Number.isFinite)) return bad("That place is gone.");
    const r = await savePlaceRect(id, clampRect({ x, y, w, h }));
    if (!r.ok) return bad(r.error);
    revalidatePath("/barn/places");
    return { ok: true, message: "Saved where it sits on the map." };
  } catch { return bad(OFFLINE); }
}
export async function horseFlagsAction(horse: string, flags: string[], today: string): Promise<ActionResult> {
  try {
    if (!isUuid(horse) || !isYmd(today)) return bad("That horse is gone.");
    const r = await saveHorseFlags(horse, flags.filter((x) => FLAGS.includes(x)), today);
    if (!r.ok) return bad(r.error);
    refresh();
    return { ok: true, message: "Saved. Turnout groups check these notes." };
  } catch { return bad(OFFLINE); }
}
