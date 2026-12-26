"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";

/** Keeps these pages on the phone, so the papers open at a gate with no signal. */
export function KeepReady({ pages, label }: { pages: string[]; label: string }) {
  const [said, setSaid] = useState("");
  async function keep() {
    const worker = "serviceWorker" in navigator ? navigator.serviceWorker.controller : null;
    if (!worker) { setSaid("This browser can't keep pages. Take a screenshot instead."); return; }
    if (!navigator.onLine) { setSaid("There's no signal right now. Do this before you leave."); return; }
    for (const page of pages) worker.postMessage({ type: "warm", page });
    setSaid("Kept on this phone. They open with no signal until you sign out.");
  }
  return <div className="flex flex-wrap items-center gap-3"><Button icon="pin" onClick={() => void keep()}>{label}</Button><p role="status">{said}</p></div>;
}
