"use client";
import { useBrowserValue } from "@core/ui/use-browser-value";
/** A day and time in the reader's own time zone. */
export function When({ iso, time = true }: { iso: string; time?: boolean }) {
  const words = useBrowserValue(() => new Date(iso).toLocaleString(undefined, time ? { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" } : { month: "short", day: "numeric", year: "numeric" }), "");
  return <time dateTime={iso}>{words}</time>;
}
