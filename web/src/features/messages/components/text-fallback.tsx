"use client";
import { useSyncExternalStore } from "react";

// No signal, or the message didn't send: open my phone's texting app with the words filled in, to my own emergency
// contact's number (phones that text by satellite can send it with no service).
function subscribe(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => { window.removeEventListener("online", cb); window.removeEventListener("offline", cb); };
}

export function TextFallback({ phone, boxId, failed }: { phone: string; boxId: string; failed: boolean }) {
  const offline = useSyncExternalStore(subscribe, () => !navigator.onLine, () => false);
  if (!offline && !failed) return null;
  const number = phone.replace(/[^\d+]/g, "");
  return (
    <a href={`sms:${number}`} className="inline-flex min-h-12 items-center font-semibold underline"
      onClick={(e) => {
        const box = document.getElementById(boxId);
        const words = box instanceof HTMLTextAreaElement ? box.value : "";
        e.currentTarget.href = `sms:${number}?&body=${encodeURIComponent(words)}`;
      }}>
      No signal? Send as a text from my phone
    </a>
  );
}
