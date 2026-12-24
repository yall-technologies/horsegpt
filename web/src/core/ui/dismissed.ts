import { useSyncExternalStore } from "react";
import { DISMISS_KEYS, type Dismissable } from "./dismissed-script";

const closed = new Set<Dismissable>();
const listeners = new Set<() => void>();
const subscribe = (onChange: () => void) => { listeners.add(onChange); return () => { listeners.delete(onChange); }; };
const isClosed = (what: Dismissable) => {
  if (closed.has(what)) return true;
  try { return localStorage.getItem(DISMISS_KEYS[what]) !== null; } catch { return false; }
};

/**
 * A strip the person can close for good on this browser. It is part of the page the server sends, so it never
 * arrives late and pushes the page down; DISMISSED_SCRIPT hides one already closed before the first paint.
 * Put data-dismiss={what} on the strip.
 */
export function useDismissed(what: Dismissable) {
  const hidden = useSyncExternalStore(subscribe, () => isClosed(what), () => false);
  const close = (answer: "1" | "0" = "1") => {
    closed.add(what);
    try { localStorage.setItem(DISMISS_KEYS[what], answer); } catch { /* private mode: closed until the next load */ }
    listeners.forEach((notify) => notify());
  };
  return { hidden, close };
}
