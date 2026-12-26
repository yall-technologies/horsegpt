// How a video is cut into pieces for sending, how long to wait after a dropped signal, and how long a waiting run is kept. Pure, unit-tested.
export const CHUNK_BYTES = 6 * 1024 * 1024;
export const BACKOFF_MS = [1000, 3000, 8000, 20000] as const;
const MS_PER_HOUR = 3_600_000;
// Answers that mean "the line is bad or busy, try again", not "no".
const TRY_AGAIN = [0, 401, 408, 409, 423, 429, 460];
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

/** The pieces still to send, from where the server says it got to. */
export function planChunks(size: number, offset = 0): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  for (let from = Math.max(0, offset); from < size; from = chunkEnd(from, size)) out.push({ from, to: chunkEnd(from, size) });
  return out;
}

const base64 = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));
/** The Upload-Metadata line of the TUS protocol: each name, a space, its value in base64. */
export const tusMetadata = (facts: Record<string, string>) => Object.entries(facts).map(([k, v]) => `${k} ${base64(v)}`).join(",");

/** Past this age a waiting run is no longer sent by itself: the member is asked. */
export const waitedTooLong = (added: number, keepHours: number, now: number) => now - added > keepHours * MS_PER_HOUR;
