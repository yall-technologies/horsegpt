"use server";
import { revalidatePath } from "next/cache";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { isDay } from "@/lib/breeding/dates";
import { getStallion, horseLabel, isUuid, parseDollars } from "@/lib/data/breeding";
import { addSemenEntry, deleteSemenEntry, ENTRY_KINDS, type EntryKind } from "@/lib/data/semen-log";
import type { BreedingResult } from "@/lib/breeding/result";

const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again when you're back online.";

/** Stallion collection log: one entry (a collection, a shipment, a breeding here, a discard, or a bill). */
export async function semenEntryAction(_: BreedingResult, f: FormData): Promise<BreedingResult> {
  try {
    const tz = await getTz();
    const today = todayIn(tz);
    const id = str(f, "stallion", 40);
    if (!isUuid(id)) return { ok: false, message: "That stallion isn't one of your horses." };
    const s = await getStallion(id);
    if (!s.horse) return { ok: false, message: "That stallion isn't one of your horses." };
    const kind = str(f, "kind", 20) as EntryKind;
    if (!ENTRY_KINDS.some(([k]) => k === kind)) return { ok: false, message: "Pick what happened." };
    const on = str(f, "on", 10) || today;
    if (!isDay(on)) return { ok: false, message: "Pick the date." };
    const strawsIn = str(f, "straws", 8).replace(/,/g, "");
    const straws = strawsIn ? Number(strawsIn) : null;
    if (strawsIn && (!Number.isInteger(straws) || straws! < 0 || straws! > 100000)) return { ok: false, message: "Straws should be a whole number, like 24." };
    if (kind !== "bill" && straws == null) return { ok: false, message: "How many straws? Use 0 if you're not sure yet." };
    const costIn = str(f, "cost", 20);
    const cost_cents = costIn ? parseDollars(costIn) : null;
    if (costIn && cost_cents == null) return { ok: false, message: "The bill should be dollars, like 150." };
    if (kind === "bill" && cost_cents == null) return { ok: false, message: "Type the bill amount." };
    const r = await addSemenEntry({
      animal_id: id, entry_kind: kind, on_date: on, facility: str(f, "facility", 120) || null, straws, cost_cents,
      mare_name: str(f, "mare", 120) || null, note: str(f, "note", 1000) || null, stallionName: horseLabel(s.horse), tz, today,
    });
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath(`/breeding/stallion/${id}`);
    revalidatePath("/calendar");
    return { ok: true, message: kind === "collection" && on >= today ? "Saved. It's on your calendar." : "Saved." };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function semenDeleteAction(_: BreedingResult, f: FormData): Promise<BreedingResult> {
  try {
    const entry = str(f, "entry", 40);
    if (!isUuid(entry)) return { ok: false, message: "Not found." };
    const r = await deleteSemenEntry(entry);
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath(`/breeding/stallion/${str(f, "stallion", 40)}`);
    revalidatePath("/calendar");
    return { ok: true, message: "Removed." };
  } catch { return { ok: false, message: OFFLINE }; }
}
