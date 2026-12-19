"use client";
import { useSyncExternalStore } from "react";

const never = () => () => {};

// A plain value only the browser knows (a feature check, the page's address, the clock zone).
// The server render uses `fallback`; the browser value arrives right after hydration. Strings, numbers and booleans only,
// so each read compares equal to the last.
export function useBrowserValue<T extends string | number | boolean>(read: () => T, fallback: T): T {
  return useSyncExternalStore(never, read, () => fallback);
}
