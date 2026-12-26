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
function read(member: string, shop: string) {
  try {
    return localStorage.getItem(basketKey(member, shop)) ?? "";
  } catch {
    return "";
  }
}

/** This member's basket for one shop, on this device. ready is false until the device has been read. */
export function useBasket(member: string, shop: string) {
  const raw = useSyncExternalStore(listen, () => read(member, shop), () => null);
  const lines = useMemo(() => parseBasket(raw), [raw]);
  const save = useCallback((next: (now: BasketLine[]) => BasketLine[]) => {
    try {
      localStorage.setItem(basketKey(member, shop), JSON.stringify(next(parseBasket(read(member, shop)))));
    } catch {
      return false;
    }
    window.dispatchEvent(new Event(CHANGED));
    return true;
  }, [member, shop]);
  return { lines, save, ready: raw !== null };
}
