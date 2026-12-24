"use client";
import { useEffect } from "react";

const ASK_AGAIN_MS = 3_600_000;
const SEND_TO = "/api/active-day";

/** Says the app was opened today: on load, and when a page left open is looked at again an hour or more later. */
export function ActiveDay() {
  useEffect(() => {
    let sentAt = 0;
    const note = () => {
      if (document.visibilityState !== "visible" || Date.now() - sentAt < ASK_AGAIN_MS) return;
      const before = sentAt;
      sentAt = Date.now();
      fetch(SEND_TO, { method: "POST" }).then((r) => { if (!r.ok) sentAt = before; }, () => { sentAt = before; });
    };
    note();
    document.addEventListener("visibilitychange", note);
    return () => document.removeEventListener("visibilitychange", note);
  }, []);
  return null;
}
