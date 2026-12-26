"use client";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { basketKey, parseBasket, type BasketLine } from "../domain/basket-rules";

const CHANGED = "horsegpt-basket";

function listen(done: () => void) {
  window.addEventListener("storage", done);
  window.addEventListener(CHANGED, done);
  return () => {
    window.removeEventListener("storage", done);
    window.removeEventListener(CHANGED, done);
  };
}
function read(shop: string) {
  try {
    return localStorage.getItem(basketKey(shop)) ?? "";
  } catch {
    return "";
  }
}

/** This device's basket for one shop. ready is false until the device has been read. */
export function useBasket(shop: string) {
  const raw = useSyncExternalStore(listen, () => read(shop), () => null);
  const lines = useMemo(() => parseBasket(raw), [raw]);
  const save = useCallback((next: (now: BasketLine[]) => BasketLine[]) => {
    try {
      localStorage.setItem(basketKey(shop), JSON.stringify(next(parseBasket(read(shop)))));
    } catch {
      return false;
    }
    window.dispatchEvent(new Event(CHANGED));
    return true;
  }, [shop]);
  return { lines, save, ready: raw !== null };
}
