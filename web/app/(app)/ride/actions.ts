"use server";
import { redirect } from "next/navigation";
import { addDays, isYmd, longDate, todayIn, ymdIn } from "@/lib/care-dates";
import { addLog, deleteLog, getUnits, updateLog } from "@/lib/data/ride";
import { KIND_LABEL, cleanRoute, distWords, isLogKind, rideStats, type Gaits } from "@/lib/ride-core";
import { saveLinks } from "@features/uploads-documents/server";
import { parseLinks } from "@features/uploads-documents";
import { getTz } from "@core/config/tz";
import { NO_SIGNAL, checkHorse, readBilling, refresh, str, uuidOrNull, type Billing, type FormResult } from "./actions-shared";

export type { FormResult };

type LogFields = Billing & { animalId: string | null; horseName: string | null; kind: string; onDate: string; minutes: number | null; what: string | null; howItWent: number | null; notes: string | null };

async function readLogForm(f: FormData): Promise<{ ok: true; v: LogFields } | { ok: false; message: string }> {
  const today = todayIn(await getTz());
  const kind = str(f, "kind", 20);
  const onDate = str(f, "date", 10);
  const minRaw = str(f, "minutes", 5);
  const howRaw = str(f, "how", 1);
  if (!isLogKind(kind)) return { ok: false, message: "Pick what kind of session it was." };
  if (!isYmd(onDate)) return { ok: false, message: "Pick the date." };
  if (onDate > addDays(today, 1)) return { ok: false, message: "That date is in the future. Log a session after it happens." };
  const minutes = minRaw === "" ? null : Number(minRaw);
  if (minutes !== null && (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440)) return { ok: false, message: "Minutes should be a whole number from 0 to 1440." };
  if (kind !== "rest" && (minutes === null || minutes === 0)) return { ok: false, message: "Say how many minutes it took." };
  const how = howRaw === "" ? null : Number(howRaw);
  if (how !== null && !(how >= 1 && how <= 5)) return { ok: false, message: "Pick how it went, from 1 to 5." };
  const horse = kind === "fitness" ? { ok: true as const, id: null, name: null } : await checkHorse(str(f, "horse", 40));
  if (!horse.ok) return horse;
  const bill = readBilling((k) => str(f, k, 40));
  if (!bill.ok) return bill;
  return {
    ok: true,
    v: { ...bill.v, animalId: horse.id, horseName: horse.name, kind, onDate, minutes, what: str(f, "what", 500) || null, howItWent: how, notes: str(f, "notes", 4000) || null },
  };
}

/** Log a ride, lesson, workout or rest day by hand. */
export async function logSessionAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const r = await readLogForm(f);
    if (!r.ok) return r;
    const v = r.v;
    const saved = await addLog({ ...v, source: "manual" });
    if (!saved.ok) return { ok: false, message: saved.error };
    const lk = await saveLinks("ride", saved.id, parseLinks(str(f, "links", 6000)));
    if (!lk.ok) { refresh(); return { ok: true, id: saved.id, message: "Session saved, but the extra links didn't attach. Open it and try again." }; }
    refresh();
    return { ok: true, id: saved.id, message: `${KIND_LABEL[v.kind]}${v.horseName ? ` on ${v.horseName}` : ""}, ${longDate(v.onDate)}${v.minutes ? `, ${v.minutes} minutes` : ""}.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}

export async function updateLogAction(_: FormResult, f: FormData): Promise<FormResult> {
  try {
    const id = uuidOrNull(str(f, "id", 40));
    if (!id) return { ok: false, message: "That session wasn't found." };
    const r = await readLogForm(f);
    if (!r.ok) return r;
    const saved = await updateLog(id, r.v);
    if (!saved.ok) return { ok: false, message: saved.error };
    const lk = await saveLinks("ride", id, parseLinks(str(f, "links", 6000)));
    if (!lk.ok) return { ok: false, message: "Changes saved, but the links didn't change. Try again." };
    refresh();
    return { ok: true, id, message: "Changes saved." };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}

export async function deleteLogAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", 40));
  if (id) await deleteLog(id);
  refresh();
  redirect("/ride?deleted=1");
}

// ---- GPS ride -----------------------------------------------------------------
export type TrackedRide = {
  clientRef: string; startedAt: number; endedAt: number; activeMs: number; breaks: number[];
  route: { type: "LineString"; coordinates: [number, number, number][] }; accuracyM: number | null;
  horse: string; kind: string; how: string; notes: string;
  links?: string; ridingFor?: string; billable?: boolean; rate?: string; ratePer?: string;
};

/** Saves a finished GPS ride. Distance, speeds and gaits are worked out again here from the points. */
export async function saveTrackedRideAction(t: TrackedRide): Promise<FormResult> {
  try {
    const tz = await getTz();
    if (!t || typeof t !== "object") return { ok: false, message: "That ride didn't come through. Try again." };
    const clientRef = uuidOrNull(String(t.clientRef ?? ""));
    const kind = t.kind === "trail" ? "trail" : "ride";
    // Stats from every point (breaks = where the rider pressed Resume); the saved route is thinned to stay small.
    const route = cleanRoute(t.route);
    const fullRoute = cleanRoute(t.route, Number.MAX_SAFE_INTEGER);
    const breaks = Array.isArray(t.breaks) ? t.breaks.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
    const stats = rideStats(fullRoute?.coordinates ?? [], breaks);
    const activeMs = Math.max(0, Math.min(Number(t.activeMs) || 0, 24 * 3600_000));
    const minutes = Math.max(1, Math.round(activeMs / 60000));
    const how = Number(t.how);
    const horse = await checkHorse(String(t.horse ?? ""));
    if (!horse.ok) return horse;
    const started = Number(t.startedAt);
    const onDate = Number.isFinite(started) && started > 0 && started <= Date.now() + 60_000 ? ymdIn(new Date(started), tz) : todayIn(tz);
    const acc = Number(t.accuracyM);
    const gaits: Gaits = stats.gaits;
    const bill = readBilling((k) => (k === "billable" ? (t.billable ? "on" : "") : k === "ridingFor" ? String(t.ridingFor ?? "") : k === "rate" ? String(t.rate ?? "") : String(t.ratePer ?? "")));
    if (!bill.ok) return bill;
    const saved = await addLog({
      animalId: horse.id, kind, onDate: isYmd(onDate) ? onDate : todayIn(tz), minutes, what: kind === "trail" ? "Trail ride (GPS)" : "Ride (GPS)",
      howItWent: how >= 1 && how <= 5 ? how : null, notes: String(t.notes ?? "").trim().slice(0, 4000) || null, source: "gps",
      distanceM: Math.round(stats.distanceM * 10) / 10, avgMps: Math.round(stats.avgMps * 100) / 100, maxMps: Math.round(stats.maxMps * 100) / 100,
      accuracyM: Number.isFinite(acc) && acc >= 0 ? Math.round(acc * 10) / 10 : null, gaits, route, clientRef, ...bill.v,
    });
    if (!saved.ok) return { ok: false, message: saved.error };
    await saveLinks("ride", saved.id, parseLinks(String(t.links ?? "").slice(0, 6000)));
    refresh();
    const u = await getUnits();
    return { ok: true, id: saved.id, message: `Ride saved: ${distWords(stats.distanceM, u)} in ${minutes} minutes${horse.name ? ` on ${horse.name}` : ""}.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}
