"use client";
import { useBrowserValue } from "@core/ui/use-browser-value";

const SHOW: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" };

/** A day and time in the member's own time zone. */
export function LocalTime({ at }: { at: string }) {
  const text = useBrowserValue(() => new Date(at).toLocaleString("en-US", SHOW), "");
  return <time dateTime={at}>{text}</time>;
}
