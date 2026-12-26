import "server-only";
import { readLiveFlag } from "@core/policy/live-flag";
import type { supabaseService } from "@core/supabase/service";
import { cogginsLines } from "../domain/coggins-lines";
import type { ReadField } from "../domain/fields-from-read";
import { linesFromForm, ownLines, type FormLine } from "../domain/form-lines";
import { BUCKET } from "../domain/uploads-data-shared";
import { askCoggins } from "./ask-coggins";
import { askForm } from "./ask-form";
import { kindOf } from "./kind-of";
import type { Paper } from "./paper-content";

type Service = NonNullable<ReturnType<typeof supabaseService>>;
type Waiting = { path: string; mediaType: string; kind: string };

async function paperAt(sb: Service, { path, mediaType }: Waiting): Promise<Paper> {
  const { data, error } = await sb.storage.from(BUCKET).download(path);
  if (error || !data) throw new Error(`file not downloaded: ${error?.message ?? "empty"}`);
  return { bytes: new Uint8Array(await data.arrayBuffer()), isPdf: kindOf(mediaType, path) === "pdf", mediaType };
}

/** Null when reading is off or didn't work: the lines are then shown blank, for the member to type. */
async function tryRead<T>(on: boolean, read: () => Promise<T | null>): Promise<T | null> {
  if (!on) return null;
  return read().catch((e: Error) => { console.error("[uploads] own form:", e.message); return null; });
}

/** The lines only this kind of paper has: a second read with its own form, when Admin has that reader on. */
export async function ownLinesFor(sb: Service, w: Waiting): Promise<ReadField[]> {
  if (w.kind === "coggins") {
    const reading = await tryRead(await readLiveFlag("coggins_reader_on"), async () => askCoggins(await paperAt(sb, w)));
    return cogginsLines(reading?.is_coggins ? reading : null);
  }
  const { data } = await sb.from("format_profiles").select("fields,record_types(label)").eq("record_type", w.kind).eq("active", true).order("created_at").limit(1).maybeSingle();
  const row = data as unknown as { fields: FormLine[]; record_types: { label: string } | null } | null;
  if (!row || !ownLines(row.fields).length) return [];
  const reading = await tryRead(await readLiveFlag("paper_forms_reader_on"), async () => askForm(await paperAt(sb, w), row.record_types?.label ?? w.kind, row.fields));
  return linesFromForm(row.fields, reading ?? []);
}
