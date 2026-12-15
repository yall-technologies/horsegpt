"use client";
import { useEffect } from "react";

// Registers the service worker so HorseGPT can be installed on a phone and shows a plain page when offline.
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Not supported or blocked: the site still works without it.
    });
  }, []);
  return null;
}
