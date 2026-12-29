import "server-only";
import { cache } from "react";
import { weekday } from "@/lib/care-dates";
import { currentStays } from "@/lib/barn-map";
import type { BoardRow } from "@/lib/barn-shared";
import { feedBoard, listAssignments } from "@/lib/data/barn";
import { barnHorses, type BarnHorse } from "./horses";
import { barnRows } from "./rows";

export type HorseCard = { id: string; animal_id: string; turnout_gear: string | null; handling: string | null; board_note: string | null };
export type HorseJob = { id: string; animal_id: string; duty_key: string; user_id: string | null; days: number[]; at_time: string | null; minutes: number | null; note: string | null };
export type JobTick = { job_id: string; created_by: string | null; created_at: string };
export type Sheet = BarnHorse & { place: string | null; placeSort: number; card: HorseCard | null; jobs: (HorseJob & { done: boolean })[]; feeds: BoardRow[] };

export const horseCards = cache(async (barn: string) => (await barnRows<HorseCard>("barn_horse_cards", "id,animal_id,turnout_gear,handling,board_note", barn)).rows);

/** Every horse at the barn with where it is, what it eats, how to handle it and who does what today. In the order you walk past them. */
export async function careSheets(barn: string, day: string): Promise<Sheet[]> {
  const [horses, cards, jobs, ticks, places, stays, board] = await Promise.all([
    barnHorses(barn), horseCards(barn), barnRows<HorseJob>("barn_horse_jobs", "id,animal_id,duty_key,user_id,days,at_time,minutes,note", barn, { eq: { active: true }, order: "at_time" }),
    barnRows<JobTick>("barn_job_ticks", "job_id,created_by,created_at", barn, { eq: { on_date: day } }),
    barnRows<{ id: string; name: string }>("barn_places", "id,name", barn, { order: "sort" }), listAssignments(barn), feedBoard(day),
  ]);
  const at = currentStays(stays.rows, day);
  const order = new Map([...places.rows].sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true })).map((p, i) => [p.id, { name: p.name, i }]));
  const done = new Set(ticks.rows.map((t) => t.job_id));
  return horses.map((h) => {
    const place = order.get(at.get(h.id)?.placeId ?? "");
    return {
      ...h, place: place?.name ?? null, placeSort: place?.i ?? order.size, card: cards.find((c) => c.animal_id === h.id) ?? null,
      jobs: jobs.rows.filter((j) => j.animal_id === h.id && j.days.includes(weekday(day))).map((j) => ({ ...j, done: done.has(j.id) })),
      feeds: board.rows.filter((b) => b.animalId === h.id),
    };
  }).sort((a, b) => a.placeSort - b.placeSort || a.name.localeCompare(b.name));
}
