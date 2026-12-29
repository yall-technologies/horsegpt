"use client";
import { useEffect } from "react";
import { forgetPush, keepPushFresh } from "../hooks/push-device";

// Registers the service worker so HorseGPT can be installed on a phone, and so pages a member opened
// recently (horses, records, Today, chats, tools, roadside help, barn work) still open with no signal.
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).then(async () => {
      const reg = await navigator.serviceWorker.ready;
      // The first visit loaded before the worker was running: hand it this page and its files to keep.
      const files = performance.getEntriesByType("resource").map((e) => e.name)
        .filter((u) => u.startsWith(location.origin + "/_next/static/"));
      reg.active?.postMessage({ type: "warm", page: location.pathname + location.search, files });
    }).catch(() => {
      // Not supported or blocked: the site still works without it.
    });
  }, []);
  return null;
}

/** Signed-in pages: tell the worker whose pages it keeps, so another member on this phone never sees them. */
export function OfflineMember({ id }: { id: number }) {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage({ type: "member", id: String(id) })).catch(() => {});
    keepPushFresh().catch(() => {});
  }, [id]);
  return null;
}

/** On sign-out: drop every saved page from this phone and stop its alerts. */
export function forgetOfflinePages() {
  forgetPush();
  try { navigator.serviceWorker?.controller?.postMessage({ type: "signed-out" }); } catch { /* no worker */ }
}
