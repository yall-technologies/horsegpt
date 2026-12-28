import { currentPins } from "./current-pins.ts";
import type { StoreApp } from "./types";

/** The pins kept on a phone that this member's account can take: apps still in the list that can be pinned, up to the limit. */
export function phonePins(old: unknown, apps: readonly StoreApp[], max: number): string[] {
  if (!Array.isArray(old)) return [];
  const can = new Set(apps.filter((a) => a.inStore && a.pinnable).map((a) => a.key));
  return currentPins(old.filter((v): v is string => typeof v === "string")).filter((key) => can.has(key)).slice(0, max);
}
