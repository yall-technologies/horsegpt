"use client";
import { useSyncExternalStore } from "react";

const never = () => () => {};

// False during the server render and hydration, true once the page runs in the browser.
// Lets a screen read the phone (storage, camera, speech) without a mismatch and without setting state in an effect.
export function useHydrated(): boolean {
  return useSyncExternalStore(never, () => true, () => false);
}
