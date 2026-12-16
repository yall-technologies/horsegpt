"use client";
import { useSyncExternalStore } from "react";

function subscribe(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => { window.removeEventListener("online", cb); window.removeEventListener("offline", cb); };
}

// Shows a plain banner when the phone loses signal.
export function OfflineBanner() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  if (online) return null;
  return (
    <div role="status" className="notice fixed inset-x-2 top-2 z-50 text-center font-semibold shadow-[var(--shadow-pop)]">
      No signal. You can read this page; sending and searching will work again when you are back online.
    </div>
  );
}
