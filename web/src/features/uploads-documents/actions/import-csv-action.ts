"use server";
import { revalidatePath } from "next/cache";
import { todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { careKinds } from "../services/care-kinds";
import { importHealth } from "../services/import-health";
import { importHorses } from "../services/import-horses";
import { importLogs } from "../services/import-logs";
import { checkHealth, checkHorses, checkRides, type HealthRow, type HorseRow, type ImportKind, type RideRow, type RowCheck } from "@/lib/travel/imports";
import { getTz } from "@core/config/tz";
import { str } from "../domain/connect-actions-shared";
import { FIELD, FILE } from "../config/limits";
import { YEAR_CHARS } from "@core/config/units";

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
  if (kind === "horses") return checkHorses(csv, (await listHorses()).rows.flatMap((h) => [callName(h)]), Number(today.slice(0, YEAR_CHARS)));
  if (kind === "health") return checkHealth(csv, await horseRefs(), await careKinds(), today);
  return checkRides(csv, await horseRefs(), today);
}


export async function importCsvAction(prev: ImportState, f: FormData): Promise<ImportState> {
  const kind = (["horses", "health", "rides"] as const).find((k) => k === str(f, "kind", FIELD.tiny)) ?? prev.kind;
  const base: ImportState = { kind, step: "start", message: null, ok: false };
  if (str(f, "step", FIELD.tiny) === "reset") return base;
  let csv = String(f.get("csv") ?? "");
  let fileName = str(f, "fileName", FIELD.line);
  const file = f.get("file");
  if (file && typeof file === "object" && "text" in file && (file as File).size > 0) {
    const fl = file as File;
    if (fl.size > FILE.csvMaxBytes) return { ...base, message: "That file is too big (over 900 KB). Split it into smaller files." };
    csv = await fl.text();
    fileName = fl.name.slice(0, FIELD.line);
  }
  if (!csv.trim()) return { ...base, message: "Pick a CSV file first." };
  if (csv.length > FILE.csvMaxBytes) return { ...base, message: "That file is too big (over 900 KB). Split it into smaller files." };
  const res = await check(kind, csv);
  if (res.problem) return { ...base, message: res.problem };
  const good = res.rows.filter((r) => r.ok);
  const view = res.rows.map((r) => ({ line: r.line, ok: r.ok, errors: r.errors, show: r.show }));
  if (str(f, "step", FIELD.tiny) !== "save") {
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
