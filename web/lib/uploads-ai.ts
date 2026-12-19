import "server-only";
import type { ModelMessage } from "@core/ai/sdk-types";
import { readStructured } from "@core/ai";
import { EXTRACT_SYSTEM, FileReadSchema, mergeReads, parseFileRead, repairFileRead, textChunks, personName, type FileRead, type MatchContext, type RegistryFoal, type RegistryHit, normName, type Extraction } from "@/lib/extract/core";
import { FLYER_SYSTEM, FlyerReadSchema, type FlyerRead } from "@/lib/extract/flyer";
import { pdfWords } from "@/lib/pdf-words";
import { getFoals, getPedigree, searchHorses } from "@/lib/registry";
import { findExistingResults } from "@/lib/data/results";
import { myRecordsForMatching, type UploadFile } from "@/lib/data/uploads";

const blank = () => ({ value: null, confidence: null, region: "", quote: "" });
function mediaOnly(kind: FileRead["document_kind"], title: string): FileRead {
  return {
    document_kind: kind, document_title: title, report_date: null, readable: true, retake_tip: null,
    horse: { name: blank(), reg_no: blank(), breed: blank(), color: blank(), sex: blank(), foal_date: blank(), foaled_in: blank(), conception: blank() },
    ancestors: [], people: [], earnings_by_year: [], earnings_total: null, placings: [],
  };
}

/** A PDF with no words and almost no bytes is empty, not unreadable: say so plainly instead of "couldn't read". */
export const EMPTY_PDF_TITLE = "Empty PDF";
export function emptyPdfRead(name: string): FileRead {
  return { ...mediaOnly("other", EMPTY_PDF_TITLE), readable: false,
    retake_tip: `${name} looks empty: it has no words or pictures in it. Check it's the right file, or send the original PDF.` };
}
export const isEmptyPdfRead = (r: FileRead) => !r.readable && r.document_title === EMPTY_PDF_TITLE;

/** A file that was kept but the reader couldn't open: it still shows in the review (with a retake tip) and is counted. */
export function unreadableRead(name: string, kind: FileRead["document_kind"] = "other"): FileRead {
  return { ...mediaOnly(kind, name), readable: false,
    retake_tip: `${name} is saved in your Uploads, but I couldn't read it just now. Try "Read again" later, or send a clearer photo or the original PDF.` };
}

// iPhone photos (HEIC) are turned into JPEG here when a browser sent them as they are (laptops can't convert HEIC):
// the reading models don't take HEIC. The stored file stays the original.
async function heicAsJpeg(bytes: Uint8Array): Promise<Uint8Array | null> {
  try {
    const { default: convert } = await import("heic-convert");
    const out = await convert({ buffer: bytes, format: "JPEG", quality: 0.88 });
    return new Uint8Array(out as ArrayBuffer);
  } catch { return null; }
}

const IMAGE_TYPES: Record<string, string> = { heic: "image/heic", heif: "image/heif", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

// Reads one stored file with the model: photos go in as pictures (vision), PDFs as their text when they
// have a text layer (otherwise the PDF itself), spreadsheets as text. Videos are kept, not read.
export async function readUploadedFile(file: UploadFile, bytes: Uint8Array | null): Promise<{ read: FileRead | null; model: string | null; error: string | null; ms: number; pages: number | null }> {
  const t0 = Date.now();
  if (file.kind === "video") return { read: mediaOnly("run_video", "Video"), model: null, error: null, ms: 0, pages: null };
  if (!bytes) return { read: null, model: null, error: "File not readable", ms: 0, pages: null };
  const intro = { type: "text" as const, text: `File name: ${file.name}. Read it and fill the schema.` };
  let pages: number | null = null;
  let pdfTextOnly: Extract<ModelMessage, { role: "user" }>["content"] | null = null; // a short PDF's text, if sending the PDF itself fails
  let content: Extract<ModelMessage, { role: "user" }>["content"];
  if (file.kind === "photo") {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    let type = file.type.startsWith("image/") ? file.type : IMAGE_TYPES[ext] ?? "image/jpeg";
    let data = bytes;
    if (/^image\/hei[cf]$/.test(type)) {
      const jpg = await heicAsJpeg(bytes);
      if (!jpg) return { read: null, model: null, error: "HEIC photo couldn't be converted", ms: Date.now() - t0, pages: null };
      data = jpg; type = "image/jpeg";
    }
    content = [intro, { type: "file", data, mediaType: type }];
  } else if (file.kind === "pdf") {
    // Whole report, not just the first pages: Equi-Stat reports run to many pages.
    const { text, pages: n } = await pdfWords(bytes, { maxPages: 300, maxChars: 1_500_000 });
    pages = n || null;
    // A long report is read in pieces side by side (one model answer can't hold hundreds of rows), then joined.
    const chunks = textChunks(text);
    if (chunks.length > 1) return readInPieces(file, chunks, n, t0);
    // No words and a tiny file: a blank page, not a scan (a scanned page is a picture of tens of KB or more).
    if (!text.trim() && bytes.length < 25_000) return { read: emptyPdfRead(file.name), model: null, error: null, ms: Date.now() - t0, pages };
    if (text.trim()) pdfTextOnly = [intro, { type: "text", text: `Text of the PDF (${n || "?"} pages):\n${text}` }];
    content = text.replace(/\s+/g, "").length > 300 && pdfTextOnly
      ? pdfTextOnly
      : [intro, { type: "file", data: bytes, mediaType: "application/pdf" }];
  } else {
    content = [intro, { type: "text", text: new TextDecoder().decode(bytes.slice(0, 200_000)) }];
  }
  const attempt = async (c: typeof content) => {
    const { output, model } = await readStructured({ system: EXTRACT_SYSTEM, messages: [{ role: "user", content: c }], schema: FileReadSchema, repair: repairFileRead });
    return { read: parseFileRead(output), model };
  };
  try {
    let r = await attempt(content).catch((e: Error) => ({ read: null, model: null, err: e.message }));
    // Some reading models refuse a PDF file (or a damaged one): a PDF with any text layer is then read from its text.
    if (!r.read && pdfTextOnly && content !== pdfTextOnly) r = await attempt(pdfTextOnly);
    if ("err" in r) return { read: null, model: null, error: String(r.err), ms: Date.now() - t0, pages };
    return { read: r.read, model: r.model, error: r.read ? null : "The model's answer didn't fit the form", ms: Date.now() - t0, pages };
  } catch (e) {
    return { read: null, model: null, error: (e as Error).message, ms: Date.now() - t0, pages };
  }
}

async function readInPieces(file: UploadFile, chunks: string[], n: number, t0: number) {
  const reads: (FileRead | null)[] = new Array(chunks.length).fill(null);
  let model: string | null = null;
  let error: string | null = null;
  let next = 0;
  const worker = async () => {
    for (let i = next++; i < chunks.length; i = next++) {
      const text = `File name: ${file.name}, part ${i + 1} of ${chunks.length} of a ${n || "?"}-page PDF. Read this part and fill the schema; list every placing row in this part.`;
      try {
        const r = await readStructured({ system: EXTRACT_SYSTEM, messages: [{ role: "user", content: [{ type: "text", text }, { type: "text", text: chunks[i] }] }], schema: FileReadSchema, repair: repairFileRead });
        reads[i] = parseFileRead(r.output); model = r.model;
      } catch (e) { error = (e as Error).message; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, chunks.length) }, worker));
  const got = reads.filter((r): r is FileRead => !!r);
  if (got.length < chunks.length) console.error(`[uploads] ${file.name}: read ${got.length} of ${chunks.length} parts${error ? ` (${error})` : ""}`);
  const read = got.length ? mergeReads(got) : null;
  return { read, model, error: read ? null : error ?? "No part could be read", ms: Date.now() - t0, pages: n || null };
}

// Looks up everything the matcher needs: registry rows for every name read, foals of the sire and dam,
// the member's own records and results we already hold. Any lookup that fails just matches nothing.
export async function matchContext(extractions: Extraction[]): Promise<MatchContext> {
  const names = new Set<string>();
  const riders = new Set<string>();
  for (const e of extractions) {
    if (e.read.horse.name.value) names.add(e.read.horse.name.value);
    for (const a of e.read.ancestors) names.add(a.name);
    for (const p of e.read.placings) if (p.rider) riders.add(personName(p.rider));
  }
  const list = [...names].slice(0, 20);
  let registryDown = false;
  const hits: Record<string, RegistryHit[]> = {};
  await Promise.all(list.map(async (n) => {
    try { hits[normName(n)] = await searchHorses(n.replace(/\s+\d{2}IBR$/i, "")); } catch { registryDown = true; }
  }));
  const paper = extractions.find((e) => e.read.document_kind === "registration_paper");
  const parents = (paper?.read.ancestors ?? []).filter((a) => a.path.length === 1);
  const foals: Record<string, RegistryFoal[]> = {};
  const ancestorYears: Record<string, string> = {};
  await Promise.all(parents.map(async (a) => {
    try {
      const f = await getFoals(a.name);
      foals[normName(a.name)] = f.map((x) => ({ horse_id: x.horse_id, name: x.name, foaled: x.foaled }));
      if (!(hits[normName(a.name)] ?? []).length && f[0]) {
        const ped = await getPedigree(f[0].horse_id);
        const row = ped.find((p) => p.path === (a.path === "S" ? "S" : "D"));
        const y = row?.ancestor_foaled && /(\d{4})/.exec(row.ancestor_foaled)?.[1];
        if (y) ancestorYears[normName(a.name)] = y;
      }
    } catch { registryDown = true; }
  }));
  const [records, results] = await Promise.all([
    myRecordsForMatching(),
    findExistingResults([...names, ...Object.values(foals).flat().map((f) => f.name)], [...riders]),
  ]);
  return {
    hits, foals, ancestorYears, registryDown,
    records: records.ok ? records.data : [],
    results: results.ok ? results.data : [],
  };
}

// Reads an event flyer, prize list or show bill (the 'flyer' kind): a photo goes in as a picture, a PDF as its text
// when it has a text layer. The answer only fills a draft event the member checks before saving.
export async function readFlyer(file: { name: string; type: string }, bytes: Uint8Array): Promise<{ read: FlyerRead | null; error: string | null }> {
  const intro = { type: "text" as const, text: `File name: ${file.name}. This is an event flyer. Read it and fill the schema.` };
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const isPdf = file.type === "application/pdf" || ext === "pdf";
  let content: Extract<ModelMessage, { role: "user" }>["content"];
  if (isPdf) {
    const { text, pages } = await pdfWords(bytes);
    content = text.replace(/\s+/g, "").length > 80
      ? [intro, { type: "text", text: `Text of the PDF (${pages || "?"} pages):\n${text.slice(0, 60_000)}` }]
      : [intro, { type: "file", data: bytes, mediaType: "application/pdf" }];
  } else {
    content = [intro, { type: "file", data: bytes, mediaType: file.type.startsWith("image/") ? file.type : IMAGE_TYPES[ext] ?? "image/jpeg" }];
  }
  try {
    const { output } = await readStructured({ system: FLYER_SYSTEM, messages: [{ role: "user", content }], schema: FlyerReadSchema });
    const parsed = FlyerReadSchema.safeParse(output);
    return parsed.success ? { read: parsed.data, error: null } : { read: null, error: "The model's answer didn't fit the form" };
  } catch (e) {
    return { read: null, error: (e as Error).message };
  }
}
