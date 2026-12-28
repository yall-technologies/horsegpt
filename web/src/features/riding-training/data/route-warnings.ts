import "server-only";
import { warningsFor } from "../domain/trail-warn";
import { rideList } from "./lists";
import { loadRideRules } from "./load-rules";
import type { SavedRoute } from "./saved-routes";
import { listReports, type TrailReport } from "./trail-reports";

/** Recent reports with a warning word on or beside a route. */
export async function routeWarnings(route: SavedRoute): Promise<{ reports: TrailReport[]; failed: boolean; label: (key: string) => string }> {
  const rules = await loadRideRules();
  const label = () => "Something else";
  if (!rules.on.trailReports) return { reports: [], failed: false, label };
  const [found, words] = await Promise.all([listReports(rules.trailReportDays), rideList("trail_word")]);
  const names = new Map(words.rows.map((w) => [w.key, w.label]));
  const warn = new Set(words.rows.filter((w) => w.detail.warn).map((w) => w.key));
  return { reports: warningsFor(route, found.rows, warn, rules.offRouteM), failed: found.failed || words.failed, label: (k) => names.get(k) ?? label() };
}
