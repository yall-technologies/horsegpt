"use client";

const KEY = "barn-screens-kept";
const EVERY_MS = 3_600_000;

/** Asks the phone to hold a fresh copy of the screens people work from, at most once an hour, so they open with no signal. */
export function keepScreens(pages: readonly string[]) {
  try {
    if (!navigator.onLine || Date.now() - Number(localStorage.getItem(KEY) ?? 0) < EVERY_MS) return;
    const worker = navigator.serviceWorker?.controller;
    if (!worker) return;
    worker.postMessage({ type: "warm", pages });
    localStorage.setItem(KEY, String(Date.now()));
  } catch { /* No room or no worker: the screens still work with signal. */ }
}
