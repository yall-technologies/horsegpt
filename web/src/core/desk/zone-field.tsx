"use client";
import { useSyncExternalStore } from "react";

const never = () => () => undefined;
/** Sends the time zone this phone or computer is set to along with a form, so a typed time means what the person sees on their own clock. */
export function ZoneField({ fallback }: { fallback: string }) {
  const zone = useSyncExternalStore(never, () => Intl.DateTimeFormat().resolvedOptions().timeZone || fallback, () => fallback);
  return <input type="hidden" name="tz" value={zone} />;
}
