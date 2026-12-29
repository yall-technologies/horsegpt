"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@core/data/db";
import { getTz } from "@core/config/tz";
import { isYmd, zonedToUtc } from "@/lib/care-dates";
import type { ActionResult } from "@/components/community/action-form";
import { CSV_MAX, DISTANCE_MAX, LINK_MAX, PROBLEMS_SHOWN, RACE_NO_MAX, TRACK_MAX, TRACK_MIN, TYPE_MAX } from "../config/limits";
import { DISCIPLINES, isSurface, phaseOf } from "../domain/race";
import { parseRaceCsv } from "../domain/race-csv";
import { lockMinutes } from "../data/numbers";
import { SIGN_IN, sorry, text } from "../data/said";
import { OFF, raceOn } from "../data/race-on";

/** Add a race with its horses, typed, pasted or read from a file, then go to it. */
export async function addRace(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await raceOn())) return OFF;
  const [track, day, time, surface, discipline] = [text(f, "track", TRACK_MAX), text(f, "date"), text(f, "time"), text(f, "surface"), text(f, "discipline")];
  const raceNo = Number(text(f, "raceNo"));
  if (track.length < TRACK_MIN) return { ok: false, message: "Type the track, for example 'Sample Downs'." };
  if (!isYmd(day)) return { ok: false, message: "Pick the race date." };
  if (time && !/^\d{2}:\d{2}$/.test(time)) return { ok: false, message: "Pick the post time, or leave it empty." };
  if (!Number.isInteger(raceNo) || raceNo < 1 || raceNo > RACE_NO_MAX) return { ok: false, message: `Race number is 1 to ${RACE_NO_MAX}.` };
  if (!isSurface(surface)) return { ok: false, message: "Pick the surface." };
  const csv = parseRaceCsv(text(f, "entries", CSV_MAX));
  if (csv.entries.length < 2) return { ok: false, message: csv.entries.length || csv.problems[0] === "The file is empty." ? "Add at least two horses: one per line, like 1, Sample Dancer, jockey, trainer." : `No horses read. ${csv.problems.slice(0, PROBLEMS_SHOWN).join(" ")}` };
  const hard = csv.problems.filter((p) => !/morning line|not used/.test(p));
  if (hard.length) return { ok: false, message: `Fix these first: ${hard.slice(0, PROBLEMS_SHOWN).join(" ")}` };
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const [tz, lock] = await Promise.all([getTz(), lockMinutes()]);
  const startsAt = time ? zonedToUtc(day, time, tz) : null;
  if (phaseOf({ status: "open", race_date: day, starts_at: startsAt }, lock, Date.now()) !== "open") return { ok: false, message: "That race already ran, so nobody could pick in it. Add a race before its post time." };
  const { data, error } = await sb.from("race_cards").insert({
    track, race_date: day, race_no: raceNo, surface, created_by: userId, distance: text(f, "distance", DISTANCE_MAX) || null, race_type: text(f, "raceType", TYPE_MAX) || null,
    discipline: DISCIPLINES.some(([k]) => k === discipline) ? discipline : "racing", starts_at: startsAt, tz, stream_url: text(f, "stream", LINK_MAX) || null,
  }).select("id").single();
  if (error) return sorry("add race", error);
  const id = (data as { id: string }).id;
  const r = await sb.from("race_entries").insert(csv.entries.map((e) => ({ card_id: id, program_no: e.programNo, horse_name: e.horseName, jockey: e.jockey, trainer: e.trainer, morning_line: e.morningLine })));
  if (r.error) {
    await sb.from("race_cards").delete().eq("id", id);
    return sorry("add race horses", r.error);
  }
  revalidatePath("/race-picks", "layout");
  redirect(`/race-picks/${id}?added=1`);
}
