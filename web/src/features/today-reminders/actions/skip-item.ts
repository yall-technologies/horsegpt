"use server";
import { closeItemAction } from "./close-item";
import { skipItem } from "../data/item-done";
import { GONE, targetOf, type DoneResult } from "../domain/action-result";
import { refreshDay } from "../services/refresh-day";
import { runAction } from "../services/run-action";

export async function skipAction(f: FormData): Promise<DoneResult> {
  return runAction(async () => {
    if (String(f.get("status") ?? "") === "skipped" && !String(f.get("at") ?? "").trim()) {
      await closeItemAction(f);
      refreshDay();
      return { ok: true, message: "Skipped this one." };
    }
    const t = targetOf(f);
    if (!t) return GONE;
    const r = await skipItem(t.id, t.at);
    if (!r.ok) return { ok: false, message: r.error };
    refreshDay();
    return { ok: true, message: "Skipped this one.", undo: r.undo };
  });
}
