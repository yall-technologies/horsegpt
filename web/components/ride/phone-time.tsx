"use client";
import { useBrowserValue } from "@core/ui/use-browser-value";

/** A moment in this phone's own time. The server can't know that zone, so it leaves a gap: two different times would make the browser draw the page again and lose a tap made meanwhile. */
export function PhoneTime({ iso, day }: { iso: string; day?: boolean }) {
  return <>{useBrowserValue(() => new Date(iso).toLocaleString([], { weekday: day ? "short" : undefined, hour: "numeric", minute: "2-digit" }), "…")}</>;
}
