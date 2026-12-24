"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Reloads the server's numbers while the page is being looked at. */
export function RefreshEvery({ ms }: { ms: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, ms);
    return () => window.clearInterval(timer);
  }, [ms, router]);
  return null;
}
