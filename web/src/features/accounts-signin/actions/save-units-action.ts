"use server";
import { saveUnits } from "@/lib/data/riding";
import { asUnits } from "@/lib/units";
import { ActionResult, refreshAll } from "../domain/settings-actions-shared";
import { OFFLINE, str } from "../domain/form-helpers";

export async function saveUnitsAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  try {
    const u = asUnits({ weight: str(f, "weight"), height: str(f, "height"), distance: str(f, "distance"), temp: str(f, "temp") });
    const r = await saveUnits(u);
    if (!r.ok) return { ok: false, message: r.error };
    refreshAll();
    return { ok: true, message: "Units saved. Every screen now shows them." };
  } catch { return { ok: false, message: OFFLINE }; }
}
