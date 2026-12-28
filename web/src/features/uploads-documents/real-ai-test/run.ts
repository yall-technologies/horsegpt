import "server-only";
import { recordKind } from "../domain/fields-from-read";
import { cogginsLines } from "../domain/coggins-lines";
import { formFromReading, gateCoggins } from "../domain/coggins-scan";
import { askCoggins } from "../services/ask-coggins";
import { cogginsContent } from "../services/coggins-content";
import { readUploadedFile } from "../services/read-uploaded-file";
import { visionCodes } from "@core/ai/pool/check-keys";
import first13 from "./papers.json";
import more from "./papers-new.json";

/** The day the gate is asked about, so the answers don't change with the calendar. */
export const ON_DAY = "2026-12-28";
export type Want = { result?: string; testDate?: string; expiresOn?: string; good?: boolean; notCoggins?: boolean; unreadable?: boolean };
/** The first 13, then the new ones, made after the new instructions were written. */
export const papers = [...first13, ...more] as { id: string; name: string; isPdf: boolean; want: Want; data: string }[];

/** One made-up paper, read the way the waiting line reads it: the general form first, then the Coggins form. Saves nothing. */
export async function runPaper(at: number) {
  const p = papers[at];
  if (!p) return null;
  const bytes = new Uint8Array(Buffer.from(p.data, "base64")), type = p.isPdf ? "application/pdf" : "image/jpeg";
  const general = await readUploadedFile({ name: p.name, kind: p.isPdf ? "pdf" : "photo", size: bytes.length, path: p.name, type, sha256: "" }, bytes);
  const kind = general.read ? recordKind(general.read) : null;
  const content = await cogginsContent({ bytes, isPdf: p.isPdf, mediaType: type });
  const read = content ? await askCoggins(content).then((r) => ({ r, error: null }), (e: Error) => ({ r: null, error: e.message })) : { r: null, error: "no words" };
  const form = formFromReading(read.r);
  const gate = gateCoggins({ testedOn: form.testDate || null, expiresOn: form.expiresOn || null, result: form.result || null }, ON_DAY);
  const w = p.want;
  const pass = !w.unreadable && !read.error && (w.notCoggins ? kind !== "coggins" && read.r?.is_coggins === false
    : kind === "coggins" && read.r?.is_coggins === true && form.result === w.result && form.testDate === w.testDate && (!w.expiresOn || form.expiresOn === w.expiresOn) && gate.good === w.good);
  return { paper: p.id, pass, want: w, before: { kind, model: general.model, error: general.error, aiDown: general.aiDown ?? false, title: general.read?.document_title }, after: read, lines: cogginsLines(read.r?.is_coggins ? read.r : null).map((l) => [l.label, l.value]), gate };
}

/** The refusal codes for paper 0, for every key and vision model. */
export const runCodes = () => visionCodes(new Uint8Array(Buffer.from(papers[0]?.data ?? "", "base64")));
