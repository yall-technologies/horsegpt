"use client";
import type { Send } from "./pieces";

const QUIET_MS = 60_000; // nothing moved for this long: the line is dead even if the phone still shows bars

/** One request with upload progress (fetch can't report it). */
export const xhrSend: Send = ({ method, url, headers, body, onSent, signal }) => new Promise((resolve, reject) => {
  const xhr = new XMLHttpRequest();
  let quiet = window.setTimeout(() => xhr.abort(), QUIET_MS);
  const stop = () => xhr.abort();
  const end = (then: () => void) => () => { window.clearTimeout(quiet); signal?.removeEventListener("abort", stop); then(); };
  xhr.open(method, url);
  for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
  xhr.upload.onprogress = (e) => {
    window.clearTimeout(quiet);
    quiet = window.setTimeout(() => xhr.abort(), QUIET_MS);
    onSent?.(e.loaded);
  };
  xhr.onload = end(() => resolve({ status: xhr.status, header: (n) => xhr.getResponseHeader(n), text: xhr.responseText }));
  xhr.onerror = xhr.onabort = end(() => reject(new Error("no answer")));
  signal?.addEventListener("abort", stop, { once: true });
  xhr.send(body ?? null);
});

/** Waits, but not past the moment the signal comes back. */
export const pauseOrSignal = (ms: number) => new Promise<void>((resolve) => {
  const go = () => { window.clearTimeout(t); window.removeEventListener("online", go); resolve(); };
  const t = window.setTimeout(go, ms);
  window.addEventListener("online", go);
});
