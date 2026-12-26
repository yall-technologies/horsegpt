// How a video is cut into pieces for sending, how long to wait after a dropped signal, and how long a waiting run is kept. Pure, unit-tested.
import { BYTES_PER_MB } from "./units.ts";

const CHUNK_MB = 6;
const WAIT_MS = { first: 1000, second: 3000, third: 8000, last: 20_000 };
const HTTP = { tookTooLong: 408, locked: 423, uploadConflict: 460 };
export const CHUNK_BYTES = CHUNK_MB * BYTES_PER_MB;
export const BACKOFF_MS = [WAIT_MS.first, WAIT_MS.second, WAIT_MS.third, WAIT_MS.last] as const;
const MS_PER_HOUR = 3_600_000;
// Answers that mean "the line is bad or busy, try again", not "no".
const TRY_AGAIN = [0, 401, HTTP.tookTooLong, 409, HTTP.locked, 429, HTTP.uploadConflict];
const SERVER_TROUBLE = 500;

/** Sending stopped because the signal did. The run can wait on the phone. */
export class NoSignal extends Error {
  constructor(message = "No signal, so nothing was sent. Try again when you have signal.") {
    super(message);
    this.name = "NoSignal";
  }
}

/** True when a failed send should wait on the phone and be tried later. */
export const isNoSignal = (error: unknown, online: boolean) => !online || error instanceof NoSignal;
export const worthRetrying = (status: number) => TRY_AGAIN.includes(status) || status >= SERVER_TROUBLE;

/** A video no bigger than one piece goes in a single send. */
export const sendsInPieces = (size: number) => size > CHUNK_BYTES;
export const chunkEnd = (offset: number, size: number) => Math.min(size, offset + CHUNK_BYTES);

const base64 = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));
/** The Upload-Metadata line of the TUS protocol: each name, a space, its value in base64. */
export const tusMetadata = (facts: Record<string, string>) => Object.entries(facts).map(([k, v]) => `${k} ${base64(v)}`).join(",");

/** Past this age a waiting run is no longer sent by itself: the member is asked. */
export const waitedTooLong = (added: number, keepHours: number, now: number) => now - added > keepHours * MS_PER_HOUR;
