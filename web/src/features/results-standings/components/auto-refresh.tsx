"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { TIME } from "../config/limits";

// Live board refresh (W19): asks the server for the board again every few seconds (an Admin setting), only while
// the screen is on view, so a phone in a pocket doesn't spend battery or data.
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!(seconds > 0)) return;
    const tick = () => { if (document.visibilityState === "visible") router.refresh(); };
    const timer = window.setInterval(tick, seconds * TIME.millis);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, [router, seconds]);
  return <p className="text-[14.5px] text-muted" role="status">Updates by itself every {seconds} seconds while open.</p>;
}
