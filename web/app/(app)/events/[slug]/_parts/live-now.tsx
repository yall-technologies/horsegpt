"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { LiveNow } from "@/lib/data/events-types";
import { liveCheck } from "@/lib/live-check";
import { LiveSection, type LiveSectionProps } from "./live";

const MS = 1000;

/** The live board. While the show runs it asks every 30 seconds what changed: a new run re-reads only the board, a change to the event re-reads the page. */
export function LiveNowSection({ eventId, stamp, seconds = 30, ...shown }: LiveSectionProps & { eventId: string; stamp: string | null; seconds?: number }) {
  const router = useRouter();
  const [newer, setNewer] = useState<{ from: LiveNow; now: LiveNow } | null>(null);
  const { onAir, now: fromPage } = shown;
  useEffect(() => {
    if (!onAir) return;
    const check = liveCheck(eventId, stamp);
    const t = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      const found = await check();
      if (found === "page") router.refresh();
      else if (found) setNewer({ from: fromPage, now: found });
    }, seconds * MS);
    return () => clearInterval(t);
  }, [router, eventId, stamp, seconds, onAir, fromPage]);
  // A page read after the board was fetched wins.
  return <LiveSection {...shown} now={newer?.from === fromPage ? newer.now : fromPage} />;
}
