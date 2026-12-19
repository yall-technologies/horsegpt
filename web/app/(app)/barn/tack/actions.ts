"use server";
import { revalidatePath } from "next/cache";
import { addDays, isYmd, todayIn } from "@/lib/care-dates";
import { CONDITIONS, readDetails, type GearDetails } from "@/lib/tack-extra";
import { getHorse } from "@/lib/data/care";
import { GEAR_KINDS, addPhoto, deleteGear, patchGear, removePhoto, saveGear, listGear } from "@/lib/data/gear";
import { getTz } from "@core/config/tz";

export type Result = { ok: boolean; message: string; id?: string };
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const num = (f: FormData, k: string): number | null | "bad" => { const s = str(f, k, 14).replace(",", ".").replace(/^\$/, ""); if (s === "") return null; const n = Number(s); return Number.isFinite(n) ? n : "bad"; };
const refresh = () => { for (const p of ["/barn/tack", "/reminders", "/calendar", "/today", "/barn"]) revalidatePath(p); };
const bad = (message: string): Result => ({ ok: false, message });

export async function saveGearAction(_: Result | null, f: FormData): Promise<Result> {
  try {
    const tz = await getTz(), today = todayIn(tz);
    const name = str(f, "name", 120), kind = str(f, "kind", 10), horse = str(f, "horse", 40);
    if (!name) return bad("Give it a name, for example \"Western saddle, 16 inch\".");
    if (!(GEAR_KINDS as readonly string[]).includes(kind)) return bad("Pick what kind of item it is.");
    if (horse && (!isUuid(horse) || !(await getHorse(horse)))) return bad("That horse isn't on your list.");
    const value = num(f, "value"), fill = num(f, "fill_g"), miles = num(f, "mileage");
    if (value === "bad" || (value != null && value < 0)) return bad("Value should be a dollar amount, 0 or more.");
    if (fill === "bad" || (fill != null && (fill < 0 || fill > 1000))) return bad("Fill is grams, 0 to 1000 (for example 200 for a medium-weight blanket).");
    if (miles === "bad" || (miles != null && miles < 0)) return bad("Mileage should be 0 or more.");
    const dates: Record<string, string | undefined> = {};
    for (const k of ["purchased_on", "cleaned_on", "checked_on", "service_due", "registration_due"]) {
      const v = str(f, k, 10);
      if (v && !isYmd(v)) return bad("One of the dates isn't a real date. Pick it again.");
      dates[k] = v || undefined;
    }
    const cond = str(f, "condition", 8);
    const fit = str(f, "fit", 600);
    const id = str(f, "id", 40);
    const old = id ? (await listGear()).rows.find((g) => g.id === id) : null;
    const details: GearDetails = {
      brand: str(f, "brand", 80) || undefined, size: str(f, "size", 40) || undefined, fit: fit || undefined,
      fit_on: fit ? (old?.details.fit === fit && old.details.fit_on ? old.details.fit_on : today) : undefined,
      value: value ?? undefined, purchased_on: dates.purchased_on, condition: CONDITIONS.some(([k]) => k === cond) ? cond : undefined,
      cleaned_on: dates.cleaned_on, checked_on: dates.checked_on, repairs: old?.details.repairs, lent: old?.details.lent ?? null,
      fill_g: fill ?? undefined, waterproof: kind === "blanket" ? str(f, "waterproof", 4) === "yes" ? true : str(f, "waterproof", 4) === "no" ? false : undefined : undefined,
      service_due: dates.service_due, registration_due: dates.registration_due, vin: str(f, "vin", 40) || undefined, mileage: miles ?? undefined,
    };
    const r = await saveGear(id || null, { name, kind, serial: str(f, "serial", 80) || null, animalId: horse || null, notes: str(f, "notes", 1000) || null, details });
    if (!r.ok) return bad(r.error);
    refresh();
    return { ok: true, message: id ? `Saved changes to "${name}".` : `Added "${name}".`, id: r.id };
  } catch { return bad(OFFLINE); }
}

export async function deleteGearAction(id: string): Promise<Result> {
  try {
    if (!isUuid(id)) return bad("That item is gone.");
    const r = await deleteGear(id);
    if (!r.ok) return bad(r.error);
    refresh();
    return { ok: true, message: "Removed." };
  } catch { return bad(OFFLINE); }
}

async function load(id: string) {
  if (!isUuid(id)) return null;
  return (await listGear()).rows.find((g) => g.id === id) ?? null;
}

/** Quick buttons: cleaned today, checked today. */
export async function markAction(id: string, what: "cleaned" | "checked"): Promise<Result> {
  try {
    const g = await load(id);
    if (!g) return bad("That item is gone.");
    const today = todayIn(await getTz());
    const r = await patchGear(id, g.kind, what === "cleaned" ? { cleaned_on: today } : { checked_on: today });
    if (!r.ok) return bad(r.error);
    refresh();
    return { ok: true, message: what === "cleaned" ? "Marked cleaned today." : "Marked checked today." };
  } catch { return bad(OFFLINE); }
}

export async function lendAction(_: Result | null, f: FormData): Promise<Result> {
  try {
    const id = str(f, "id", 40), g = await load(id);
    if (!g) return bad("That item is gone.");
    const to = str(f, "to", 80), due = str(f, "due", 10);
    if (!to) return bad("Who has it? Type a name.");
    if (due && !isYmd(due)) return bad("Pick the day it is due back.");
    const today = todayIn(await getTz());
    const r = await patchGear(id, g.kind, { lent: { to, on: today, due: due || undefined } });
    if (!r.ok) return bad(r.error);
    refresh();
    return { ok: true, message: `Lent to ${to}${due ? `, due back ${due}` : ""}.` };
  } catch { return bad(OFFLINE); }
}

export async function returnedAction(id: string): Promise<Result> {
  try {
    const g = await load(id);
    if (!g) return bad("That item is gone.");
    const r = await patchGear(id, g.kind, { lent: null }, ["lent"]);
    if (!r.ok) return bad(r.error);
    refresh();
    return { ok: true, message: "Marked back in the tack room." };
  } catch { return bad(OFFLINE); }
}

export async function repairAction(_: Result | null, f: FormData): Promise<Result> {
  try {
    const id = str(f, "id", 40), g = await load(id);
    if (!g) return bad("That item is gone.");
    const what = str(f, "what", 200), on = str(f, "on", 10) || todayIn(await getTz()), cost = num(f, "cost");
    if (!what) return bad("What was fixed? For example \"Replaced billet\".");
    if (!isYmd(on) || on > addDays(todayIn(await getTz()), 1)) return bad("Pick the day it was fixed. It can't be in the future.");
    if (cost === "bad" || (cost != null && cost < 0)) return bad("Cost should be 0 or more.");
    const repairs = [...(readDetails({ repairs: g.details.repairs }).repairs ?? []), { on, what, ...(cost != null ? { cost } : {}) }].sort((a, b) => b.on.localeCompare(a.on)).slice(0, 40);
    const r = await patchGear(id, g.kind, { repairs, condition: g.details.condition === "repair" ? "good" : g.details.condition });
    if (!r.ok) return bad(r.error);
    refresh();
    return { ok: true, message: `Repair saved${cost ? `: $${cost}` : ""}.` };
  } catch { return bad(OFFLINE); }
}

export async function photoAction(_: Result | null, f: FormData): Promise<Result> {
  try {
    const id = str(f, "id", 40), file = f.get("photo");
    if (!isUuid(id)) return bad("That item is gone.");
    if (!(file instanceof File) || file.size === 0) return bad("Pick a photo first.");
    const r = await addPhoto(id, file);
    if (!r.ok) return bad(r.error);
    refresh();
    return { ok: true, message: "Photo added." };
  } catch { return bad(OFFLINE); }
}

export async function removePhotoAction(id: string, path: string): Promise<Result> {
  try {
    if (!isUuid(id)) return bad("That item is gone.");
    const r = await removePhoto(id, path.slice(0, 300));
    if (!r.ok) return bad(r.error);
    refresh();
    return { ok: true, message: "Photo removed." };
  } catch { return bad(OFFLINE); }
}
