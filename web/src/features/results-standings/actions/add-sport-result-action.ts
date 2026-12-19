"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { submitSportResult } from "../data/sport-results";
import { isHttpUrl, isUploadSport, uploadSports } from "../domain/sport-results-core";
import { resultsRules } from "../data/rules";
import type { ActionResult } from "@/components/community/action-form";
import { txt } from "../domain/form-read";
import { FIELD, NUM } from "../config/limits";

// Add one result for a sport with no published results. It waits for review and doesn't count until then.
export async function addSportResultAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await getMe())) return { ok: false, message: "Sign in to add results." };
  const discipline = String(f.get("sport") ?? "");
  if (!isUploadSport(discipline, uploadSports((await resultsRules()).list("upload_sports")))) return { ok: false, message: "Pick the sport." };
  const event = txt(f, "event", 200), horse = txt(f, "horse", FIELD.name), date = txt(f, "date", FIELD.date);
  if (!event || event.length < 2) return { ok: false, message: "Type the event or show name." };
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, message: "Pick the date of the event." };
  if (date > new Date().toISOString().slice(0, FIELD.date)) return { ok: false, message: "The date can't be in the future." };
  if (!horse) return { ok: false, message: "Type the horse's name." };
  const placeRaw = txt(f, "place", FIELD.placeDigits), moneyRaw = txt(f, "money", FIELD.moneyDigits)?.replace(/[$,\s]/g, "") ?? null;
  const place = placeRaw ? Number(placeRaw.replace(/\D/g, "")) : null;
  if (placeRaw && (!place || place < 1 || place > NUM.lastPlace)) return { ok: false, message: "Placing should be a number like 1 or 12." };
  const money = moneyRaw ? Number(moneyRaw) : null;
  if (moneyRaw && (money == null || !Number.isFinite(money) || money < 0)) return { ok: false, message: "Money should be a number like 450." };
  const sourceUrl = txt(f, "source_url", FIELD.link), sourceNote = txt(f, "source_note", 500);
  if (sourceUrl && !isHttpUrl(sourceUrl)) return { ok: false, message: "The source link should start with https://" };
  if (!sourceUrl && (!sourceNote || sourceNote.length < FIELD.minNote)) return { ok: false, message: "Say where this result comes from: paste a link, or name the program, paper or posted sheet." };
  const r = await submitSportResult({
    discipline, event, date, location: txt(f, "location", FIELD.place), className: txt(f, "class", FIELD.place), place, horse,
    rider: txt(f, "rider", FIELD.name), extra: txt(f, "extra", FIELD.name), score: txt(f, "score", FIELD.score), money, sourceUrl, sourceNote,
  });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/add-results/sports");
  return { ok: true, message: `Added. It shows as "Waiting for review" and won't count until a reviewer checks the ${sourceUrl ? "link" : "source"} you gave.` };
}
