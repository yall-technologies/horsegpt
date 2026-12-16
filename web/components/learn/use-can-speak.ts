"use client";
import { useSyncExternalStore } from "react";

// True when this browser can read aloud (speech synthesis). Assumes yes on the server, so nothing jumps after load.
const noop = () => () => {};
export function useCanSpeak(): boolean {
  return useSyncExternalStore(noop, () => typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined", () => true);
}
