"use server";
import { revalidatePath } from "next/cache";
import { todayIn } from "@/lib/care-dates";
import { readProfile, type HorseProfile } from "@/lib/blanket";
import { saveBlanket, saveBlanketProfile } from "@/lib/data/blanket";
import { getHorse } from "@/lib/data/care";
import { getTz } from "@core/config/tz";

export type ActionResult = { ok: boolean; message: string; id?: string };
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const bad = (message: string): ActionResult => ({ ok: false, message });
const refresh = () => { for (const p of ["/weather", "/barn", "/barn/tack", "/tools/blankets"]) revalidatePath(p); };

/** Save one horse's blanket profile (clip, condition, age, shelter, runs cold or warm, size). */
export async function saveProfileAction(horseId: string, p: HorseProfile): Promise<ActionResult> {
  try {
    if (!isUuid(horseId) || !(await getHorse(horseId))) return bad("Pick a horse.");
    const clean = readProfile({ clipped: p.clipped, condition: p.condition, age: p.age, shelter: p.shelter, runs: p.runs, size_in: p.sizeIn });
    const r = await saveBlanketProfile(horseId, clean, todayIn(await getTz()));
    if (!r.ok) return bad(r.error);
    refresh();
    return { ok: true, message: "Saved this horse's blanket profile.", id: r.id };
  } catch { return bad(OFFLINE); }
}

const num = (s: string) => (s === "" || !Number.isFinite(Number(s)) ? null : Number(s));
export async function saveBlanketAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  try {
    const name = String(f.get("name") ?? "").trim().slice(0, 120);
    const fill = num(String(f.get("fill") ?? "").trim());
    const size = num(String(f.get("size") ?? "").trim());
    const horse = String(f.get("horse") ?? "");
    const id = String(f.get("id") ?? "");
    if (!name) return bad("Give the blanket a name, for example \"Medium turnout, blue\".");
    if (fill == null || fill < 0 || fill > 1000) return bad("Fill in grams: 0 for a sheet, up to 1,000. It is on the tag or the brand's page.");
    if (size != null && (size < 40 || size > 95)) return bad("Size in inches should be between 40 and 95, or leave it empty.");
    if (horse && (!isUuid(horse) || !(await getHorse(horse)))) return bad("That horse isn't on your list.");
    const r = await saveBlanket(id && isUuid(id) ? id : null, { name, fillG: fill, waterproof: f.get("waterproof") === "on", sizeIn: size, horseId: horse || null });
    if (!r.ok) return bad(r.error);
    refresh();
    return { ok: true, message: `Saved "${name}".`, id: r.id };
  } catch { return bad(OFFLINE); }
}
