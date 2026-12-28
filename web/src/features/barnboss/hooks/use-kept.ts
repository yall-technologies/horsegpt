"use client";
import { useSyncExternalStore } from "react";
import { shownFor } from "../domain/waiting";
import { read, readNothing, watch, type Kept } from "./kept";

export const useKept = (): Kept => useSyncExternalStore(watch, read, readNothing);

/** True while the page on the screen is a saved copy from another day. Its ticks belong to that day, not to today. */
export const isOldPage = (k: Kept) => Boolean(k.pageDay) && k.pageDay !== k.today;

export const useOldPage = (): boolean => isOldPage(useKept());

/** What a tick box should show: what this phone is waiting to send for today, else what the page said, unless the page is from another day. */
export function useTick(): (target: string, on: boolean) => boolean {
  const kept = useKept();
  const old = isOldPage(kept);
  return (target, on) => shownFor(kept.mine, target, kept.today) ?? (old ? false : on);
}
