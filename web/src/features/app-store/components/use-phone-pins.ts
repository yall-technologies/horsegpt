"use client";
import { useEffect, useRef } from "react";
import { currentPins } from "../domain/current-pins";

const OLD_KEY = "hg.apps.pinned";

/** Pins used to live on each phone. The first time a member with none on their account opens the app, theirs move over, once. */
export function usePhonePins(fromAccount: boolean, save: (pins: string[]) => void) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    try {
      const old: unknown = JSON.parse(localStorage.getItem(OLD_KEY) ?? "null");
      localStorage.removeItem(OLD_KEY);
      if (fromAccount || !Array.isArray(old)) return;
      const pins = currentPins(old.filter((v): v is string => typeof v === "string"));
      if (pins.length) save(pins);
    } catch { /* storage is closed or the old value can't be read: the starting pins stay */ }
  }, [fromAccount, save]);
}
