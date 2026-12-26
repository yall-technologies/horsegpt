"use server";
import { DESK_START, LIST, YEARS_AHEAD } from "../config/limits";
import { id, whole } from "../domain/form";
import { appSettings } from "../services/app-settings";
import { importReport as runImport, type ImportState } from "../services/import-report";

const EARLIEST = 1950;

/** Preview (step "preview") or save (step "save") an uploaded breeding report. The text is read again every time. */
export async function importReport(_: ImportState, f: FormData): Promise<ImportState> {
  const stallion = id(f, "stallion"), season = whole(f, "season", EARLIEST, new Date().getUTCFullYear() + YEARS_AHEAD);
  if (!stallion || !season) return { ok: false, message: "That stallion or season wasn't found." };
  const most = (await appSettings()).number("breeding_import_rows", DESK_START.importRows) * LIST.csvLine;
  const file = f.get("file");
  if (file instanceof File && file.size > most) return { ok: false, message: "That file is too big. Split the report and add it in parts." };
  const text = file instanceof File && file.size ? await file.text() : String(f.get("text") ?? "");
  if (text.length > most) return { ok: false, message: "That is too much at once. Split the report and add it in parts." };
  return runImport(stallion, text, season, f.get("step") === "save");
}
