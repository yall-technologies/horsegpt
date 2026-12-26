"use server";
import { saveLinks } from "@features/uploads-documents/server";
import { parseLinks } from "@features/uploads-documents";
import { MS_PER_MINUTE, MS_PER_SECOND } from "@core/config/units";
import { ID_CHARS, LINKS_CHARS, NOTES_CHARS, RATING_MAX } from "../config/limits";
import { NO_SIGNAL, checkHorse, readBilling, refresh, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { addGpsRide } from "../data/gps-ride";
import { rideSwitchOn } from "../data/load-rules";
import { readDayType } from "../data/read-log-form";
import { saveHeart } from "../data/ride-write";
import { getSavedRoute } from "../data/saved-routes";
import { stableRef } from "../data/stable-ref";
import { getUnits } from "../data/units";
import { cleanRoute, distWords } from "../domain/ride-core";
import { HOURS_PER_DAY, SEC_PER_HOUR } from "../domain/measures";
import { isVisibility } from "../domain/ride-rules";
import { cleanLegs, type TrackedRide } from "../domain/tracked-form";

const DAY_MS = HOURS_PER_DAY * SEC_PER_HOUR * MS_PER_SECOND;
const VISIBILITY_CHARS = 10;

/** Saves a finished GPS ride: one ride for each horse. Everything is worked out again here from the points. */
export async function saveTrackedRideAction(t: TrackedRide, f: FormData): Promise<FormResult> {
  try {
    const clientRef = uuidOrNull(String(t?.clientRef ?? ""));
    const legs = cleanLegs(t?.legs);
    if (!clientRef || !legs.length) return { ok: false, message: "That ride didn't come through. Try again." };
    if (!(await rideSwitchOn("tracking"))) return { ok: false, message: "Saving GPS rides is switched off right now. Your ride is kept on this phone." };
    const horses = new Map<string, string | null>();
    for (const id of new Set(legs.flatMap((l) => l.horses))) {
      const h = await checkHorse(id);
      if (!h.ok) return h;
      if (h.id) horses.set(id, h.name);
    }
    const day = await readDayType(f);
    if (!day.ok) return day;
    const bill = readBilling((k) => str(f, k, k === "ridingFor" ? NOTES_CHARS : ID_CHARS));
    if (!bill.ok) return bill;
    const how = Number(str(f, "how", 1));
    const seen = str(f, "visibility", VISIBILITY_CHARS);
    const route = t.routeId ? (await getSavedRoute(String(t.routeId))).route : null;
    const accuracy = Number(t.accuracyM);
    const same = {
      kind: day.kind, dayType: day.key ?? null, what: `${day.label} (GPS)`, howItWent: how >= 1 && how <= RATING_MAX ? how : null, notes: str(f, "notes", NOTES_CHARS) || null,
      visibility: isVisibility(seen) ? seen : undefined, routeId: route?.id ?? null, accuracyM: t.accuracyM != null && accuracy >= 0 ? accuracy : null,
    };
    let firstId = "", distanceM = 0, activeMs = 0;
    for (const [i, leg] of legs.entries()) {
      const points = cleanRoute({ coordinates: leg.points }, Number.MAX_SAFE_INTEGER)?.coordinates ?? [];
      const ridden = leg.horses.filter((h) => horses.has(h));
      for (const [n, animalId] of (ridden.length ? ridden : [null]).entries()) {
        const first = i === 0 && n === 0;
        const { saved, stats } = await addGpsRide({
          ...same, animalId, points, breaks: leg.breaks, activeMs: Math.min(leg.activeMs, DAY_MS),
          clientRef: first ? clientRef : stableRef(`${clientRef}:${i}:${n}`), billing: first ? bill.v : undefined,
        });
        if (!saved.ok) return { ok: false, message: saved.error };
        if (n === 0) { distanceM += stats.distanceM; activeMs += leg.activeMs; await saveHeart(saved.id, "strap", leg.beats); }
        if (first) { firstId = saved.id; await saveLinks("ride", saved.id, parseLinks(str(f, "links", LINKS_CHARS))); }
      }
    }
    refresh();
    const names = [...horses.values()].filter(Boolean).join(", ");
    const minutes = Math.max(1, Math.round(activeMs / MS_PER_MINUTE));
    return { ok: true, id: firstId, message: `Ride saved: ${distWords(distanceM, await getUnits())} in ${minutes} minutes${names ? ` on ${names}` : ""}.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
