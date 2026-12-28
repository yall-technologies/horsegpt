import type { Metadata } from "next";
import { callName, listHorses } from "@/lib/data/care";
import { Warnings } from "../components/places/warnings";
import { SwitchedOff } from "../components/places/switched-off";
import { Tracker } from "../components/track/tracker";
import { myLiveLink } from "../data/live-link";
import { loadLogOptions } from "../data/log-options";
import { rideList } from "../data/lists";
import { loadRideRules } from "../data/load-rules";
import { loadRidePrefs } from "../data/prefs";
import { routeWarnings } from "../data/route-warnings";
import { myCheckin } from "../data/safety";
import { getSavedRoute } from "../data/saved-routes";
import { getUnits } from "../data/units";
import { cleanSteps } from "../domain/sessions";

export const trackMetadata: Metadata = { title: "Track a ride" };
type Search = { day?: string; route?: string; session?: string };

/** The tracker. ?day=1 tracks a whole day, ?route= follows a saved route, ?session= calls out a timed session. */
export async function TrackPage({ searchParams }: { searchParams: Promise<Search> }) {
  const [sp, rules] = await Promise.all([searchParams, loadRideRules()]);
  if (!rules.on.tracking) return <SwitchedOff title="Track a ride" />;
  const [horses, units, checkin, live, prefs, choices, { route }, sessions] = await Promise.all([
    listHorses(), getUnits(), myCheckin(), rules.on.liveLink ? myLiveLink() : null, loadRidePrefs(), loadLogOptions(), getSavedRoute(sp.route ?? ""),
    sp.session && rules.on.sessions ? rideList("session", true) : null,
  ]);
  const warned = route && await routeWarnings(route);
  const day = sp.day === "1" && rules.on.allDay;
  const session = sessions?.rows.find((s) => s.key === sp.session);
  return (
    <>
      <h1 className="mb-3 max-[300px]:text-[18px]">{day ? "Track my whole day" : "Track a ride"}</h1>
      <Tracker mode={day ? "day" : "ride"} horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} units={units} checkin={checkin ? { backAt: checkin.backAt } : null}
        live={live} rules={rules} prefs={prefs} choices={choices} route={route && { id: route.id, name: route.name, line: route.line }}
        session={session ? { key: session.key, label: session.label, steps: cleanSteps(session.detail.steps) } : null}
        warnings={warned && <Warnings reports={warned.reports} label={warned.label} />} />
    </>
  );
}
