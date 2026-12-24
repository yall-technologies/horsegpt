"use client";
import { useEffect } from "react";
import { signalTally } from "./signal-tally";

const SEND_EVERY_MS = 60_000;
const MAX_ROWS = 100;
const PERCENT = 100;
const SEND_TO = "/api/signals";

type Timed = PerformanceResourceTiming & { responseStatus?: number };

/** Times the answers this app gets, as the member feels them, and sends counts once a minute. Never who, never the full address. */
export function SignalReporter({ samplePercent }: { samplePercent: number }) {
  useEffect(() => {
    if (typeof PerformanceObserver === "undefined" || Math.random() * PERCENT >= samplePercent) return;
    const tally = signalTally();
    const count = (e: Timed) => {
      const url = new URL(e.name, location.origin);
      const ours = url.origin === location.origin && url.pathname !== SEND_TO && !url.pathname.startsWith("/_next/");
      const asked = e.entryType === "navigation" || e.initiatorType === "fetch" || e.initiatorType === "xmlhttprequest";
      // No answer at all (no signal, page closed) says nothing about the server.
      if (!ours || !asked || !e.responseStart || e.responseStatus === 0) return;
      tally.add(url.pathname, e.responseStatus ?? 0, e.responseStart - e.startTime);
    };
    const watch = new PerformanceObserver((list) => (list.getEntries() as Timed[]).forEach(count));
    for (const type of ["navigation", "resource"]) watch.observe({ type, buffered: true });
    const send = () => {
      const rows = tally.take(MAX_ROWS);
      if (rows.length) navigator.sendBeacon(SEND_TO, new Blob([JSON.stringify(rows)], { type: "application/json" }));
    };
    const onHide = () => { if (document.visibilityState === "hidden") send(); };
    const timer = window.setInterval(send, SEND_EVERY_MS);
    document.addEventListener("visibilitychange", onHide);
    return () => { send(); watch.disconnect(); window.clearInterval(timer); document.removeEventListener("visibilitychange", onHide); };
  }, [samplePercent]);
  return null;
}
