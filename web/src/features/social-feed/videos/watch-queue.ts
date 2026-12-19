import { parseQueue, WATCH_QUEUE_KEY, type QueuedWatch } from "../domain/offline-video";
import { watchAction } from "./video-actions";

// Plays made with no signal wait on the phone and go out, oldest first, when the signal returns. A play the server
// refuses (video gone or hidden) is dropped, not retried forever.
const read = () => parseQueue(localStorage.getItem(WATCH_QUEUE_KEY));
const write = (q: QueuedWatch[]) => localStorage.setItem(WATCH_QUEUE_KEY, JSON.stringify(q));
let flushing = false;

export async function sendWatch(w: QueuedWatch): Promise<void> {
  if (!navigator.onLine) { write([...read(), w]); return; }
  try { await watchAction(w.id, w.seconds, w.finished); } catch { write([...read(), w]); }
}

export async function flushWatches(): Promise<void> {
  if (flushing || !navigator.onLine) return;
  flushing = true;
  try {
    let q = read();
    while (q.length && navigator.onLine) {
      const [w, ...rest] = q;
      try { if (w) await watchAction(w.id, w.seconds, w.finished); } catch { break; }
      q = rest;
      write(q);
    }
  } finally { flushing = false; }
}

/** Call once on screens with videos: sends waiting plays now and whenever the phone comes back online. */
export function watchFlushOnOnline(): () => void {
  void flushWatches();
  const on = () => { void flushWatches(); };
  window.addEventListener("online", on);
  return () => window.removeEventListener("online", on);
}
