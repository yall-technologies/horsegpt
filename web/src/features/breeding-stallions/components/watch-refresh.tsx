"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { WATCH_REFRESH_MS } from "../config/limits";

const typing = () => document.activeElement?.matches("input, textarea, select") ?? false;

/** Asks again while the screen is showing, so an alarm appears without a tap. Waits while someone is typing. */
export function WatchRefresh() {
  const router = useRouter();
  useEffect(() => {
    const ask = () => { if (document.visibilityState === "visible" && !typing()) router.refresh(); };
    const timer = setInterval(ask, WATCH_REFRESH_MS);
    document.addEventListener("visibilitychange", ask);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", ask); };
  }, [router]);
  return null;
}
