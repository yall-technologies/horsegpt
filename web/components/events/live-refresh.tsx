"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

// While a show is live, re-reads the page every 30 seconds so the board and arena status stay current.
export function LiveRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}
