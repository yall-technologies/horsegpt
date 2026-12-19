"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isYmd, todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import {
  addCamera, careKinds, createFeed, importHealth, importHorses, importLogs, myBarns, removeCamera, revokeFeed, type CameraKind,
} from "@/lib/data/connect";
import { checkHealth, checkHorses, checkRides, type HealthRow, type HorseRow, type ImportKind, type RideRow, type RowCheck } from "@/lib/travel/imports";
import { getTz } from "@core/config/tz";

export type FormResult = { ok: boolean; message: string; id?: string } | null;
const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

// ---- calendar link ----
export type FeedResult = { ok: boolean; message: string; url?: string } | null;
export async function createFeedAction(_: FeedResult, f: FormData): Promise<FeedResult> {
  const r = await createFeed(str(f, "label", 60) || "My calendar app");
  if (!r.ok) return { ok: false, message: r.error };
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "horsegpt.com";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("127.") || host.startsWith("localhost") ? "http" : "https");
  revalidatePath("/connect");
  return { ok: true, message: "Your calendar link is ready. Copy it now: for your safety it's only shown once.", url: `${proto}://${host}/api/calendar-feed/${r.token}.ics` };
}

export async function revokeFeedAction(f: FormData): Promise<void> {
  await revokeFeed(str(f, "id", 40));
  revalidatePath("/connect");
}

// ---- cameras ----
const KINDS: CameraKind[] = ["hls", "mjpeg", "image", "page"];
export async function addCameraAction(_: FormResult, f: FormData): Promise<FormResult> {
  const name = str(f, "name", 80);
  const url = str(f, "url", 500);
  let kind = str(f, "kind", 10) as CameraKind;
  const barnId = str(f, "barn", 40) || null;
  const animalId = str(f, "horse", 40) || null;
  if (!name) return { ok: false, message: "Give the camera a name, for example 'Foaling stall'." };
  if (!/^https:\/\/[^ ]{3,500}$/.test(url)) return { ok: false, message: "The camera link has to start with https:// (secure links only)." };
  if (!KINDS.includes(kind)) kind = /\.m3u8(\?|$)/i.test(url) ? "hls" : "page";
  if (barnId && (!isId(barnId) || !(await myBarns()).some((b) => b.id === barnId))) return { ok: false, message: "Pick one of your barns, or none." };
  if (animalId && (!isId(animalId) || !(await listHorses()).rows.some((h) => h.id === animalId))) return { ok: false, message: "That horse isn't on your list." };
  const r = await addCamera({ name, streamUrl: url, kind, barnId, animalId });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/connect/cameras");
  redirect(`/connect/cameras/${r.id}?new=1`);
}

export async function removeCameraAction(f: FormData): Promise<void> {
  await removeCamera(str(f, "id", 40));
  revalidatePath("/connect/cameras");
  redirect("/connect/cameras");
}

// ---- CSV imports: check first (preview), then save ----
export type ImportState = {
  kind: ImportKind; step: "start" | "preview" | "done"; message: string | null; ok: boolean;
  csv?: string; fileName?: string; headers?: string[]; rows?: Pick<RowCheck<unknown>, "line" | "ok" | "errors" | "show">[]; good?: number;
};
const HEAD: Record<ImportKind, string[]> = {
  horses: ["Name", "Registered name", "Breed", "Sex", "Color", "Foal year"],
  health: ["Date", "Horse", "Kind", "Details"],
  rides: ["Date", "Minutes", "Miles", "Horse", "Notes"],
};

async function horseRefs() {
  const { rows } = await listHorses();
  return rows.map((h) => ({ id: h.id, names: [callName(h), h.name, h.barnName ?? ""].filter(Boolean) }));
}

async function check(kind: ImportKind, csv: string) {
  const today = todayIn(await getTz());
  if (kind === "horses") return checkHorses(csv, (await listHorses()).rows.flatMap((h) => [callName(h)]), Number(today.slice(0, 4)));
  if (kind === "health") return checkHealth(csv, await horseRefs(), await careKinds(), today);
  return checkRides(csv, await horseRefs(), today);
}

export async function importCsvAction(prev: ImportState, f: FormData): Promise<ImportState> {
  const kind = (["horses", "health", "rides"] as const).find((k) => k === str(f, "kind", 10)) ?? prev.kind;
  const base: ImportState = { kind, step: "start", message: null, ok: false };
  if (str(f, "step", 10) === "reset") return base;
  let csv = String(f.get("csv") ?? "");
  let fileName = str(f, "fileName", 120);
  const file = f.get("file");
  if (file && typeof file === "object" && "text" in file && (file as File).size > 0) {
    const fl = file as File;
    if (fl.size > 900_000) return { ...base, message: "That file is too big (over 900 KB). Split it into smaller files." };
    csv = await fl.text();
    fileName = fl.name.slice(0, 120);
  }
  if (!csv.trim()) return { ...base, message: "Pick a CSV file first." };
  if (csv.length > 900_000) return { ...base, message: "That file is too big (over 900 KB). Split it into smaller files." };
  const res = await check(kind, csv);
  if (res.problem) return { ...base, message: res.problem };
  const good = res.rows.filter((r) => r.ok);
  const view = res.rows.map((r) => ({ line: r.line, ok: r.ok, errors: r.errors, show: r.show }));
  if (str(f, "step", 10) !== "save") {
    return {
      kind, step: "preview", ok: good.length > 0, csv, fileName, headers: HEAD[kind], rows: view, good: good.length,
      message: good.length === res.rows.length ? `All ${good.length} rows look right. Check them, then tap Save.`
        : good.length === 0 ? "None of the rows can be saved yet. Fix the problems shown and pick the file again."
        : `${good.length} of ${res.rows.length} rows look right. Rows with a problem are skipped unless you fix them and pick the file again.`,
    };
  }
  if (!good.length) return { kind, step: "preview", ok: false, csv, fileName, headers: HEAD[kind], rows: view, good: 0, message: "Nothing to save: every row has a problem." };
  let saved: { ok: true; count: number } | { ok: false; error: string };
  if (kind === "horses") {
    saved = await importHorses(good.map((r) => r.value as HorseRow));
  } else if (kind === "health") {
    saved = await importHealth(good.map((r) => r.value as HealthRow));
  } else {
    const logs = await importLogs(good.map((r) => {
      const v = r.value as RideRow;
      return { animalId: v.animalId, onDate: v.date, minutes: v.minutes, distanceM: v.distanceM, avgSpeedMps: null, what: "Imported ride", notes: v.notes, route: null, kind: "ride" as const };
    }));
    saved = logs.ok ? { ok: true, count: logs.ids.length } : logs;
  }
  if (!saved.ok) return { kind, step: "preview", ok: false, csv, fileName, headers: HEAD[kind], rows: view, good: good.length, message: saved.error };
  revalidatePath("/connect/import");
  revalidatePath("/horses");
  revalidatePath("/care");
  const what = kind === "horses" ? (saved.count === 1 ? "horse" : "horses") : kind === "health" ? (saved.count === 1 ? "health record" : "health records") : (saved.count === 1 ? "ride" : "rides");
  return { kind, step: "done", ok: true, message: `Saved ${saved.count} ${what}.${good.length < res.rows.length ? ` ${res.rows.length - good.length} rows with problems were skipped.` : ""}` };
}

// ---- GPX rides (read in the browser; one ride per call keeps each request small) ----
export async function importGpxRideAction(_: FormResult, f: FormData): Promise<FormResult> {
  const today = todayIn(await getTz());
  let ride: { date?: unknown; minutes?: unknown; distanceM?: unknown; avgSpeedMps?: unknown; name?: unknown; route?: { type?: unknown; coordinates?: unknown } };
  try { ride = JSON.parse(String(f.get("ride") ?? "")); } catch { return { ok: false, message: "That ride couldn't be read. Pick the file again." }; }
  const date = typeof ride.date === "string" && isYmd(ride.date) ? ride.date : str(f, "date", 10);
  if (!isYmd(date) || date > today) return { ok: false, message: "Pick the date of the ride (today or before)." };
  const coords = ride.route?.coordinates;
  if (ride.route?.type !== "LineString" || !Array.isArray(coords) || coords.length < 2 || coords.length > 5000
    || !coords.every((c) => Array.isArray(c) && c.length >= 2 && c.length <= 3 && Math.abs(Number(c[0])) <= 180 && Math.abs(Number(c[1])) <= 90 && (c[2] === null || c[2] === undefined || Number.isFinite(c[2])))) {
    return { ok: false, message: "The route in that file isn't usable. Try exporting it again as GPX." };
  }
  const route = { type: "LineString", coordinates: coords.map((c: number[]) => [Number(c[0]), Number(c[1]), c[2] ?? null]) };
  if (JSON.stringify(route).length > 480_000) return { ok: false, message: "That route is too big to save." };
  const num = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? v : null);
  const animalId = str(f, "horse", 40) || null;
  if (animalId && !(await listHorses()).rows.some((h) => h.id === animalId)) return { ok: false, message: "That horse isn't on your list." };
  const minutes = num(ride.minutes, 1440);
  const r = await importLogs([{
    animalId, onDate: date, minutes: minutes === null ? null : Math.round(minutes), distanceM: num(ride.distanceM, 500_000),
    avgSpeedMps: num(ride.avgSpeedMps, 30), what: (str(f, "what", 200) || (typeof ride.name === "string" ? ride.name.slice(0, 200) : "") || "Imported ride"),
    notes: str(f, "notes", 4000) || null, route, kind: "trail",
  }]);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/connect/import");
  return { ok: true, id: r.ids[0], message: "Ride saved." };
}
