import "server-only";
import { db } from "@core/data/db";
import { loadAll, loadRows } from "@core/data/safe";
import { askOne } from "@core/desk/call";
import type { Board, StopRow, Visit } from "../domain/types";

export const proBoard = (page: string, day: string) => askOne<Board>("pro_board", { p_page: page, p_day: day });

export async function dayStops(page: string, day: string) {
  const { sb } = await db();
  return loadRows<StopRow>(sb.from("pro_stops").select("id,day,starts_at,minutes,person_id,horse_ids,place,note,status").eq("page_id", page).eq("day", day).order("sort").order("created_at"));
}

/** Visits still to be finished or paid. */
export async function openVisits(page: string) {
  const { sb } = await db();
  return loadAll<Visit>((from, to) => sb.from("pro_visits").select("*").eq("page_id", page).or("status.eq.draft,and(status.eq.finished,paid_on.is.null,charge_cents.gt.0)").order("visited_on", { ascending: false }).order("id").range(from, to));
}
