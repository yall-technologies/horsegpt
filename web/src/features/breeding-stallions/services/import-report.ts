import "server-only";
import { revalidatePath } from "next/cache";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { createBreeding, getStallion } from "@/lib/data/breeding";
import { DESK_START } from "../config/limits";
import { alreadyHere, parseReport, type ImportMare } from "../domain/report-csv";
import { appSettings } from "@/lib/breeding/settings";
import { loadReport } from "./load-report";

export type ImportRow = { line: number; mare: string; detail: string; says: "new" | "here" | "bad"; why?: string; match?: string };
export type ImportState = { ok: boolean; message: string; rows?: ImportRow[]; text?: string } | null;

/** Reads an uploaded breeding report. `save` adds the new mares; without it this is only the preview. */
export async function importReport(stallionId: string, text: string, season: number, save: boolean): Promise<ImportState> {
  const stallion = await getStallion(stallionId);
  if (!stallion.horse) return { ok: false, message: "Only the stallion's side can add his breeding report." };
  const settings = await appSettings();
  const read = parseReport(text, { season, maxLines: settings.number("breeding_import_rows", DESK_START.importRows), today: todayIn(await getTz()) });
  if (read.problem) return { ok: false, message: read.problem };
  const have = await loadReport(stallionId);
  if (have.state !== "ok") return { ok: false, message: "His breedings can't be read right now. Nothing was saved: try again in a minute." };

  const fresh: ImportMare[] = read.mares.filter((m) => !alreadyHere(m, have.rows));
  if (save) {
    let added = 0;
    for (const m of fresh) {
      const r = await createBreeding({
        season_year: m.season, mare_animal_id: null, mare_registry_id: null, mare_reg_number: m.registration, mare_name: m.mare, stallion_animal_id: stallionId, stallion_registry_id: null,
        stallion_name: stallion.horse.name, method: m.method, bred_dates: m.dates, status: m.status, notes: null,
      });
      if (r.ok) added++;
    }
    if (added) revalidatePath("/breeding", "layout");
    const missed = fresh.length - added;
    const counts = `${added} added, ${read.mares.length - fresh.length} already here, ${read.problems.length} not read.`;
    return missed ? { ok: false, message: `${counts} ${missed} did not save. Try again and only the missing ones are added.` } : { ok: true, message: counts };
  }

  const numbers = [...new Set(read.mares.flatMap((m) => (m.registration ? [m.registration] : [])))];
  const sb = await supabaseServer();
  const known = numbers.length ? (await loadRows<{ number: string; name: string }>(sb.rpc("horses_by_reg_number", { p_numbers: numbers }))).rows : [];
  const rows: ImportRow[] = [
    ...read.mares.map((m): ImportRow => ({
      line: m.line, mare: m.mare, says: fresh.includes(m) ? "new" : "here",
      detail: [m.registration ? `number ${m.registration}` : null, `${m.season} season`, m.dates.length ? `bred ${m.dates.join(", ")}` : "no breeding date"].filter(Boolean).join(" · "),
      match: known.find((k) => k.number === m.registration)?.name,
    })),
    ...read.problems.map((p): ImportRow => ({ line: p.line, mare: p.mare, detail: "", says: "bad", why: p.why })),
  ].sort((a, b) => a.line - b.line);
  return { ok: true, message: fresh.length ? `${fresh.length} to add. Check the list, then save.` : "Nothing new to add.", rows, text: fresh.length ? text : undefined };
}
