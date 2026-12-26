"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@core/ui";
import { pushState, turnPushOff, turnPushOn, type PushResult, type PushState } from "../hooks/push-device";

const SAYS: Record<Exclude<PushState, "checking">, string> = {
  unsupported: "This browser can't show alerts. Open HorseGPT in Chrome, Edge, Firefox or Safari.",
  "install-first": "On an iPhone or iPad, add HorseGPT to your Home Screen first, then open it from there and come back here.",
  blocked: "Alerts are blocked for HorseGPT on this device. Allow notifications for horsegpt.com in your browser or phone settings, then reload this page.",
  off: "Get an alert here even when HorseGPT is closed.",
  on: "Alerts are on for this device.",
};
const WENT_WRONG: Partial<Record<PushResult, string>> = {
  "not-ready": "Phone alerts aren't switched on yet. Nothing was changed.",
  failed: "That didn't go through. Check your signal and try again.",
};

/** Turns alerts on or off for the phone or computer this is opened on. The one place that does it. */
export function PushToggle() {
  const [state, setState] = useState<PushState>("checking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { pushState().then(setState).catch(() => setState("unsupported")); }, []);

  async function change() {
    setBusy(true);
    setError(null);
    const result = await (state === "on" ? turnPushOff() : turnPushOn());
    if (result === "not-ready" || result === "failed") setError(WENT_WRONG[result] ?? null);
    else setState(result);
    setBusy(false);
  }

  return (
    <section aria-label="Alerts on this device" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div>
        <h2 className="font-semibold">Alerts on this device</h2>
        <p role="status" className="text-[14.5px] text-muted">{state === "checking" ? "Checking…" : SAYS[state]}</p>
      </div>
      {(state === "on" || state === "off") && (
        <Button type="button" variant={state === "on" ? "secondary" : "primary"} disabled={busy} onClick={() => void change()}>
          {busy ? "One moment…" : state === "on" ? "Turn off alerts" : "Turn on alerts"}
        </Button>
      )}
      {state === "install-first" && <Link href="/help/install" className="inline-flex min-h-12 items-center font-semibold">Show me how</Link>}
      {error && <p role="alert" className="error-box sm:col-span-2">{error}</p>}
    </section>
  );
}
