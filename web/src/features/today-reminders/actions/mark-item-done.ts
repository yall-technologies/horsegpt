"use server";
import { addDays, isYmd, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { closeItemAction } from "./close-item";
import { completeItem } from "../data/item-done";
import { clip, isUuid } from "../domain/reminder-parse";
import { GONE, targetOf, type DoneResult } from "../domain/action-result";
import { refreshDay } from "../services/refresh-day";
import { runAction } from "../services/run-action";

const NOTE_MAX = 1000;
const PRODUCT_MAX = 120;
const DATE_LEN = 10;

/** Done from any screen. A bare tap is enough; the item's own page adds the day, horses, note, product and next date. */
export async function doneAction(f: FormData): Promise<DoneResult> {
  return runAction(async () => {
    if (String(f.get("status") ?? "") === "done" && !String(f.get("at") ?? "").trim()) {
      await closeItemAction(f);
      refreshDay();
      return { ok: true, message: "Done." };
    }
    const t = targetOf(f);
    if (!t) return GONE;
    const today = todayIn(await getTz());
    const doneOn = clip(String(f.get("done_on") ?? ""), DATE_LEN);
    if (doneOn && (!isYmd(doneOn) || doneOn > addDays(today, 1))) return { ok: false, message: "Pick the day it was done. It can't be in the future." };
    const nextOn = clip(String(f.get("next_on") ?? ""), DATE_LEN);
    if (nextOn && (!isYmd(nextOn) || nextOn <= (doneOn || today))) return { ok: false, message: "The next one has to be after the day it was done." };
    const picks = f.has("pick_horses") ? f.getAll("horse").map(String).filter(isUuid) : undefined;
    if (picks && !picks.length) return { ok: false, message: "Pick at least one horse." };
    const r = await completeItem(t.id, t.at, {
      note: clip(String(f.get("note") ?? ""), NOTE_MAX) || null, product: clip(String(f.get("product") ?? ""), PRODUCT_MAX) || null, horses: picks,
      ...(doneOn ? { doneOn } : {}), ...(f.has("next_on") ? { nextOn: nextOn || null } : {}),
    });
    if (!r.ok) return { ok: false, message: r.error };
    refreshDay();
    return { ok: true, message: r.words, undo: r.undo };
  });
}
