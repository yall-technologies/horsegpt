import "server-only";
import type { ModelMessage } from "@core/ai/sdk-types";
import { NoModelAvailable, readStructured } from "@core/ai";
import { livePrompt } from "@core/ai/prompts";
import { FileReadSchema, mergeReads, parseFileRead, repairFileRead, textChunks, type FileRead } from "../domain/extract-core";
import { pdfWords } from "./pdf-words";
import type { UploadFile } from "../domain/uploads-data-shared";
import { IMAGE_TYPES, mediaOnly } from "../domain/uploads-ai-shared";
import { emptyPdfRead } from "./empty-pdf-read";
import { FILE } from "../config/limits";

// iPhone photos (HEIC) are turned into JPEG here when a browser sent them as they are (laptops can't convert HEIC):
// the reading models don't take HEIC. The stored file stays the original.
async function heicAsJpeg(bytes: Uint8Array): Promise<Uint8Array | null> {
  try {
    const { default: convert } = await import("heic-convert");
    const out = await convert({ buffer: bytes, format: "JPEG", quality: 0.88 });
    return new Uint8Array(out as ArrayBuffer);
  } catch { return null; }
}


// True when no AI account could take the job, so the file itself was never judged.
const aiDown = (e: unknown): boolean => e instanceof NoModelAvailable && e.down;

// Reads one stored file with the model: photos go in as pictures (vision), PDFs as their text when they
// have a text layer (otherwise the PDF itself), spreadsheets as text. Videos are kept, not read.
export async function readUploadedFile(file: UploadFile, bytes: Uint8Array | null): Promise<{ read: FileRead | null; model: string | null; error: string | null; ms: number; pages: number | null; aiDown?: boolean }> {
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
    if (!text.trim() && bytes.length < FILE.emptyPdfMaxBytes) return { read: emptyPdfRead(file.name), model: null, error: null, ms: Date.now() - t0, pages };
    if (text.trim()) pdfTextOnly = [intro, { type: "text", text: `Text of the PDF (${n || "?"} pages):\n${text}` }];
    content = text.replace(/\s+/g, "").length > FILE.pdfTextMinChars && pdfTextOnly
      ? pdfTextOnly
      : [intro, { type: "file", data: bytes, mediaType: "application/pdf" }];
  } else {
    content = [intro, { type: "text", text: new TextDecoder().decode(bytes.slice(0, FILE.plainTextMaxBytes)) }];
  }
  const attempt = async (c: typeof content) => {
    const { output, model } = await readStructured({ system: await livePrompt("uploads.extract"), messages: [{ role: "user", content: c }], schema: FileReadSchema, repair: repairFileRead });
    return { read: parseFileRead(output), model };
  };
  try {
    let r = await attempt(content).catch((e: Error) => ({ read: null, model: null, err: e.message, aiDown: aiDown(e) }));
    // Some reading models refuse a PDF file (or a damaged one): a PDF with any text layer is then read from its text.
    if (!r.read && pdfTextOnly && content !== pdfTextOnly) r = await attempt(pdfTextOnly);
    if ("err" in r) return { read: null, model: null, error: String(r.err), ms: Date.now() - t0, pages, aiDown: r.aiDown };
    return { read: r.read, model: r.model, error: r.read ? null : "The model's answer didn't fit the form", ms: Date.now() - t0, pages };
  } catch (e) {
    return { read: null, model: null, error: (e as Error).message, ms: Date.now() - t0, pages, aiDown: aiDown(e) };
  }
}


async function readInPieces(file: UploadFile, chunks: string[], n: number, t0: number) {
  const reads: (FileRead | null)[] = new Array(chunks.length).fill(null);
  let model: string | null = null;
  let error: string | null = null;
  let down = true;
  let next = 0;
  const worker = async () => {
    for (let i = next++; i < chunks.length; i = next++) {
      const text = `File name: ${file.name}, part ${i + 1} of ${chunks.length} of a ${n || "?"}-page PDF. Read this part and fill the schema; list every placing row in this part.`;
      try {
        const r = await readStructured({ system: await livePrompt("uploads.extract"), messages: [{ role: "user", content: [{ type: "text", text }, { type: "text", text: chunks[i] ?? "" }] }], schema: FileReadSchema, repair: repairFileRead });
        reads[i] = parseFileRead(r.output); model = r.model;
      } catch (e) { error = (e as Error).message; if (!aiDown(e)) down = false; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(FILE.readWorkers, chunks.length) }, worker));
  const got = reads.filter((r): r is FileRead => !!r);
  if (got.length < chunks.length) console.error(`[uploads] ${file.name}: read ${got.length} of ${chunks.length} parts${error ? ` (${error})` : ""}`);
  const read = got.length ? mergeReads(got) : null;
  return { read, model, error: read ? null : error ?? "No part could be read", ms: Date.now() - t0, pages: n || null, aiDown: !read && down };
}
