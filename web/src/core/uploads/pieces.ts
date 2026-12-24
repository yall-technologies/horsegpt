// Sends a file in pieces (the TUS standard Supabase Storage speaks). When the signal drops it waits, asks how much
// arrived and carries on from there, so a dropped connection never starts a video over.
import { BYTES_PER_MIB, MS_PER_SECOND } from "../config/units.ts";

const PIECE_MIB = 6; // Supabase takes exactly this piece size
export const PIECE_BYTES = PIECE_MIB * BYTES_PER_MIB;
const FIRST_WAIT_MS = MS_PER_SECOND;
const LONGEST_WAIT_S = 30;
const LONGEST_WAIT_MS = LONGEST_WAIT_S * MS_PER_SECOND;
const HTTP = { ok: 200, redirect: 300, badRequest: 400, notFound: 404, conflict: 409, gone: 410, tooBig: 413, locked: 423, tooMany: 429, server: 500 };
const GONE: number[] = [HTTP.notFound, HTTP.gone];
const TRY_LATER: number[] = [HTTP.conflict, HTTP.locked, HTTP.tooMany];

export type Reply = { status: number; header: (name: string) => string | null; text: string };
export type Ask = { method: "POST" | "HEAD" | "PATCH"; url: string; headers: Record<string, string>; body?: Blob; onSent?: (bytes: number) => void; signal?: AbortSignal };
/** Sends one request. Rejects only when there was no answer (no signal). */
export type Send = (ask: Ask) => Promise<Reply>;
export type Place = { url: string; path: string };
export type Memory = { get: () => Promise<Place | null>; set: (p: Place) => Promise<void>; clear: () => Promise<void> };
export type Job = {
  file: Blob; bucket: string; path: string; type: string; upsert: boolean; endpoint: string;
  headers: () => Promise<Record<string, string>>; send: Send; memory: Memory; pause: (ms: number) => Promise<void>;
  /** How long to keep waiting without anything getting through before giving up. */
  patienceMs: number; onProgress?: (part: number, waiting: boolean) => void; signal?: AbortSignal;
};
export type Trouble = "stopped" | "cancelled" | "too-big" | "no-storage" | "signed-out" | "refused";
export class UploadError extends Error {
  readonly trouble: Trouble;
  readonly part: number;
  constructor(trouble: Trouble, part = 0) { super(`upload ${trouble}`); this.trouble = trouble; this.part = part; }
}

const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const ok = (r: Reply) => r.status >= HTTP.ok && r.status < HTTP.redirect;
const exists = (r: Reply) => r.status === HTTP.conflict || (r.status === HTTP.badRequest && /exist|duplicate/i.test(r.text));
const later = (r: Reply) => r.status >= HTTP.server || TRY_LATER.includes(r.status);

function refuse(r: Reply, part: number): never {
  if (r.status === HTTP.tooBig || /maximum allowed size|too large/i.test(r.text)) throw new UploadError("too-big", part);
  throw new UploadError(/bucket not found/i.test(r.text) ? "no-storage" : "refused", part);
}

/** Uploads the file and returns the path it was stored at: the earlier one when an earlier try is carried on. */
export async function sendInPieces(job: Job): Promise<string> {
  const { file, memory, signal } = job;
  let place = await memory.get();
  let sent: number | null = null; // null: ask storage how much it has
  let part = 0;
  let lastPieceOut = false;
  let wait = FIRST_WAIT_MS;
  let waited = 0;
  const show = (bytes: number, waiting = false) => { part = file.size ? bytes / file.size : 1; job.onProgress?.(part, waiting); };
  const done = async (path: string) => { await memory.clear(); show(file.size); return path; };
  const ask = async (a: Omit<Ask, "headers" | "signal"> & { headers?: Record<string, string> }) =>
    job.send({ ...a, headers: { ...(await job.headers()), "Tus-Resumable": "1.0.0", ...a.headers }, signal });

  for (;;) {
    if (signal?.aborted) throw new UploadError("cancelled", part);
    try {
      if (!place) {
        const meta = Object.entries({ bucketName: job.bucket, objectName: job.path, contentType: job.type, cacheControl: "3600" });
        const r = await ask({ method: "POST", url: job.endpoint, headers: {
          "Upload-Length": String(file.size), "x-upsert": String(job.upsert), "Upload-Metadata": meta.map(([k, v]) => `${k} ${b64(v)}`).join(","),
        } });
        const where = r.header("location");
        if (ok(r) && where) {
          place = { url: new URL(job.endpoint).origin + new URL(where, job.endpoint).pathname, path: job.path };
          sent = 0;
          await memory.set(place);
        } else if (lastPieceOut && exists(r)) return await done(job.path); // it had all arrived; only the answer was lost
        else if (!later(r) || exists(r)) refuse(r, part);
      } else if (sent === null) {
        const r = await ask({ method: "HEAD", url: place.url });
        if (ok(r)) { sent = Number(r.header("upload-offset") ?? 0); show(sent); }
        else if (GONE.includes(r.status)) { place = null; await memory.clear(); continue; }
        else if (!later(r)) { await memory.clear(); refuse(r, part); }
      } else if (sent >= file.size) {
        return await done(place.path);
      }
      if (place && sent !== null && sent < file.size) {
        const from: number = sent;
        lastPieceOut = from + PIECE_BYTES >= file.size;
        sent = null;
        const r = await ask({ method: "PATCH", url: place.url, body: file.slice(from, from + PIECE_BYTES),
          headers: { "Upload-Offset": String(from), "Content-Type": "application/offset+octet-stream" }, onSent: (n) => show(from + n) });
        if (ok(r)) {
          sent = Number(r.header("upload-offset") ?? from);
          if (sent > from) { waited = 0; wait = FIRST_WAIT_MS; show(sent); continue; }
        } else if (!later(r) && !GONE.includes(r.status)) { await memory.clear(); refuse(r, part); }
      } else if (place && sent !== null) continue;
    } catch (e) {
      if (e instanceof UploadError) throw e;
      sent = null; // no answer: find out how much arrived once the signal is back
    }
    if (signal?.aborted) throw new UploadError("cancelled", part);
    if (waited >= job.patienceMs) throw new UploadError("stopped", part);
    job.onProgress?.(part, true);
    await job.pause(wait);
    waited += wait;
    wait = Math.min(wait + wait, LONGEST_WAIT_MS);
  }
}
