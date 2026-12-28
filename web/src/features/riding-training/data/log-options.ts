import "server-only";
import { isLogKind, LOG_KINDS } from "../domain/ride-core";
import { rideList } from "./lists";
import { loadRidePrefs } from "./prefs";

export type DayType = { key: string; label: string; kind: string };

/** The day types to pick from (Admin's and my own). The list didn't load: the short built-in kinds still work. */
export async function loadDayTypes(): Promise<DayType[]> {
  const list = await rideList("day_type");
  if (!list.rows.length) return LOG_KINDS.map(([key, label]) => ({ key, label, kind: key }));
  return list.rows.map((e) => ({ key: e.key, label: e.label, kind: e.detail.kind && isLogKind(e.detail.kind) ? e.detail.kind : "workout" }));
}

export async function loadLogOptions() {
  const [dayTypes, prefs] = await Promise.all([loadDayTypes(), loadRidePrefs()]);
  return { dayTypes, visibility: prefs.visibility };
}
