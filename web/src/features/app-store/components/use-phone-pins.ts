"use client";
import { useEffect, useRef } from "react";
import { phonePins } from "../domain/phone-pins";
import type { StoreData } from "../domain/types";

const OLD_KEY = "hg.apps.pinned";

/**
 * Pins used to live on each phone. The first time a member with none on their account opens the app, theirs move over, once.
 * The phone's copy goes only after the account has them, so a list that didn't load or a save that failed is tried again next time.
 */
export function usePhonePins(data: StoreData, save: (pins: string[]) => Promise<boolean>) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !data.listRead) return;
    done.current = true;
    const forget = () => { try { localStorage.removeItem(OLD_KEY); } catch { /* storage is closed: nothing to take away */ } };
    try {
      const pins = data.fromAccount ? [] : phonePins(JSON.parse(localStorage.getItem(OLD_KEY) ?? "null"), data.apps, data.pinsMax);
      if (pins.length) save(pins).then((ok) => { if (ok) forget(); });
      else forget();
    } catch { /* storage is closed or the old value can't be read: the starting pins stay */ }
  }, [data, save]);
}
