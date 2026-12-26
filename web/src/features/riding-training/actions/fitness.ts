"use server";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { NO_SIGNAL, refresh, str, type FormResult } from "../data/action-shared";
import { rideList } from "../data/lists";
import { addLog } from "../data/ride-write";
import { fitnessWhat } from "../domain/fitness";
import { RATING_MAX } from "../config/limits";

const PROGRAM_KEY_CHARS = 60;
const DAY_CHARS = 3;

// ---- rider fitness ----------------------------------------------------------------
export async function logFitnessAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const today = todayIn(await getTz());
    const programs = await rideList("fitness_program");
    if (programs.failed) return { ok: false, message: NO_SIGNAL };
    const p = programs.rows.find((x) => x.key === str(f, "program", PROGRAM_KEY_CHARS));
    const s = p?.detail.sessions?.find((x) => x.day === Number(str(f, "day", DAY_CHARS)));
    if (!p || !s) return { ok: false, message: "Pick a session from the program." };
    const how = Number(str(f, "how", 1));
    const saved = await addLog({
      animalId: null, kind: "fitness", onDate: today, minutes: s.minutes, what: fitnessWhat(p.label, s), howItWent: how >= 1 && how <= RATING_MAX ? how : null, notes: null, source: "manual",
    });
    if (!saved.ok) return { ok: false, message: saved.error };
    refresh();
    return { ok: true, id: saved.id, message: `Logged: ${p.label}, day ${s.day}. Nice work.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
