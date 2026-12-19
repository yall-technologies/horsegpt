"use server";
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/app/(app)/barn/actions";
import { isYmd, todayIn } from "@/lib/care-dates";
import { fromLines, horseKey, roundKeys, splitKey, withPhotoFlag } from "@/lib/rounds";
import { reportProblem, saveRound, tickHorse } from "@/lib/data/barn-deep";
import { getTz } from "@core/config/tz";

const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const refresh = () => { for (const p of ["/barn", "/barn/checklists", "/today"]) revalidatePath(p); };
const bad = (message: string): ActionResult => ({ ok: false, message });

export async function saveRoundAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  try {
    const name = str(f, "name", 80), tod = str(f, "time", 10), due = str(f, "due", 5), id = str(f, "id", 40);
    const rows = fromLines(str(f, "items", 4000)).slice(0, 60);
    if (!name) return bad("Give the list a name, for example \"Morning rounds\".");
    if (!rows.length) return bad("Add at least one thing to check, one per line.");
    if (due && !/^\d{2}:\d{2}$/.test(due)) return bad("Pick the time it should be done by, or leave it empty.");
    const days = f.getAll("days").map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
    if (!days.length) return bad("Pick at least one day.");
    const r = await saveRound(id || null, { name, timeOfDay: ["morning", "noon", "evening", "night", "any"].includes(tod) ? tod : null, days, items: roundKeys(rows, due || null) });
    if (!r.ok) return bad(r.error);
    refresh();
    return { ok: true, message: id ? `Saved changes to "${name}".` : `Added "${name}".`, id: r.id };
  } catch { return bad(OFFLINE); }
}

/** Tick one horse on a per-horse item. A problem puts a note on the horse's record and tells its owner. */
export async function tickHorseAction(list: string, itemKey: string, horse: string, on: boolean, p?: { problem: boolean; note: string; photo: boolean; round: string; item: string; barn: string | null }): Promise<ActionResult> {
  try {
    if (!isUuid(list) || !isUuid(horse) || splitKey(itemKey).horse) return bad("That item is gone.");
    const today = todayIn(await getTz());
    const note = p?.problem ? withPhotoFlag(p.note.trim().slice(0, 480), p.photo) || null : null;
    if (p?.problem && !p.note.trim()) return bad("Say what looked wrong, even a few words.");
    const r = await tickHorse(list, horseKey(itemKey, horse), on, today, { problem: !!p?.problem, note });
    if (!r.ok) return bad(r.error);
    let extra = "";
    if (on && p?.problem) {
      const rep = await reportProblem({ animalId: horse, round: p.round.slice(0, 80), item: p.item.slice(0, 80), note: note ?? "", photo: p.photo, barnId: p.barn && isUuid(p.barn) ? p.barn : null, date: isYmd(today) ? today : todayIn("UTC") });
      extra = rep.ok ? (rep.id === "told" ? " A note is on the horse's record and its owner was told in the app." : " A note is on the horse's record.") : " The tick saved, but the note on the horse's record did not. Add it by hand.";
    }
    refresh();
    return { ok: true, message: `${on ? (p?.problem ? "Marked: something's wrong." : "Ticked.") : "Unticked."}${extra}` };
  } catch { return bad(OFFLINE); }
}
