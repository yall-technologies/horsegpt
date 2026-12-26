"use client";
import { useHydrated } from "@core/ui/use-hydrated";
import { clock, dayName, dueText } from "../../domain/when";

const SHOW = { clock, day: dayName, due: dueText } as const;
/** A time in the reader's own time zone. The server doesn't know that zone, so the words arrive with the page's script. */
export function LocalTime({ iso, show = "clock", className }: { iso: string; show?: keyof typeof SHOW; className?: string }) {
  const here = useHydrated();
  return <time dateTime={iso} className={className}>{here ? SHOW[show](iso) : ""}</time>;
}
