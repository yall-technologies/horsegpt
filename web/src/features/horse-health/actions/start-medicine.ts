"use server";
import { todayIn } from "@/lib/care-dates";
import { callName, getHorses } from "@/lib/data/care";
import { getTz } from "@core/config/tz";
import { healthLists } from "../data/lists";
import { healthNumbers } from "../data/numbers";
import { onNow } from "../data/medicine";
import { startWarnings } from "../domain/drug-check";
import { isSlot, readStages } from "../domain/stages";
import { showAgain } from "../services/show-again";
import { startCourse } from "../services/start-course";

/** ask: something to read first. The form shows it with a button to go ahead. */
export type AskFirst = { ok: boolean; message: string; ask?: boolean } | null;
const ROUTES = ["oral", "im", "iv", "sq", "topical", "joint", "eye", "other"];
const CLASH_NOT_CHECKED = "The medicine list didn't load, so we couldn't check for medicines that don't go together. Ask your vet before you save.";
const HORSES_MAX = 30, DRUG_LETTERS = 120, UNIT_LETTERS = 20, NOTE_LETTERS = 1000, WEEK_MINUTES = 10_080, SUPPLY_MAX = 100_000;

export async function startMedicineAction(_: AskFirst, f: FormData): Promise<AskFirst> {
  const text = (k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
  const ids = [...new Set(f.getAll("horse").map(String))].slice(0, HORSES_MAX);
  if (!ids.length) return { ok: false, message: "Pick at least one horse." };
  const mine = await getHorses(ids), horses = ids.flatMap((i) => mine.find((h) => h.id === i) ?? []);
  if (horses.length !== ids.length) return { ok: false, message: "One of those horses isn't on your list." };
  const drug = text("drug", DRUG_LETTERS), stages = readStages(f), tz = await getTz(), today = todayIn(tz);
  if (!drug) return { ok: false, message: "Say what the medicine is, for example \"Adequan i.m.\"." };
  if (typeof stages === "string") return { ok: false, message: stages };
  if (stages.length > (await healthNumbers()).health_stages_max) return { ok: false, message: "That's too many steps for one course." };
  const first = { date: text("date", UNIT_LETTERS) || today, time: text("time", UNIT_LETTERS) || "07:00" };
  if (!isSlot(first)) return { ok: false, message: "Pick the day and time of the first dose." };
  const typed = text("on_hand", UNIT_LETTERS), onHand = typed ? Math.floor(Number(typed)) : null;
  if (onHand != null && !(onHand >= 0 && onHand <= SUPPLY_MAX)) return { ok: false, message: "Type how many doses you have as a whole number." };
  if (f.get("sure") !== "1") {
    const { drugGroups, failed: noList } = await healthLists();
    const warnings = (await Promise.all(horses.map(async (h) => startWarnings(drug, await onNow(h.id, today), drugGroups).map((w) => `${callName(h)}: ${w}`)))).flat();
    if (noList) warnings.push(CLASH_NOT_CHECKED);
    if (warnings.length) return { ok: false, ask: true, message: warnings.join(" ") };
  }
  const remind = text("remind", UNIT_LETTERS), route = text("route", UNIT_LETTERS);
  const course = { drug, unit: text("unit", UNIT_LETTERS) || null, route: ROUTES.includes(route) ? route : null, notes: text("notes", NOTE_LETTERS) || null, first, stages, onHand,
    remindMinutes: remind === "" ? null : Math.max(0, Math.min(WEEK_MINUTES, Math.floor(Number(remind)) || 0)) };
  const done: string[] = [], failed: string[] = [];
  let problem = "";
  for (const h of horses) { const r = await startCourse(h.id, course, tz); if (r.ok) done.push(callName(h)); else { failed.push(callName(h)); problem ||= r.error; } }
  for (const h of horses) await showAgain(h.id);
  if (!done.length) return { ok: false, message: problem };
  const doses = stages.reduce((n, s) => n + s.doses, 0);
  const ok = `Started ${drug} for ${done.join(", ")}: ${doses} dose${doses === 1 ? "" : "s"}${stages.length > 1 ? ` in ${stages.length} steps` : ""}, each on the calendar.`;
  return { ok: true, message: failed.length ? `${ok} Not saved for ${failed.join(", ")}: try those again.` : ok };
}
