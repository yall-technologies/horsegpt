"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { pinned } from "../domain/lists";
import { AppIcon } from "./app-icon";
import { PinButton } from "./pin-button";
import { useApps } from "./apps-context";

const STEP = "grid h-12 w-10 place-items-center rounded-[12px] text-ink hover:bg-soft disabled:cursor-not-allowed disabled:opacity-40";
const ARROW = 22;

/** Put the pinned apps in order, take one off, or bring back a hidden app. */
export function PinOrder() {
  const { apps, picks, shiftPin, setHidden } = useApps();
  const [open, setOpen] = useState(false);
  const pins = pinned(apps, picks);
  const hidden = apps.filter((a) => picks.hidden.includes(a.key));
  if (!open) return <Button size="sm" onClick={() => setOpen(true)}>Change my pins</Button>;
  return (
    <section aria-labelledby="pins-h" className="grid gap-3 rounded-[16px] border border-line bg-side p-4">
      <div className="flex items-center justify-between gap-3"><h2 id="pins-h">My pins</h2><Button size="sm" onClick={() => setOpen(false)}>Done</Button></div>
      {pins.length === 0 ? <p className="text-muted">Nothing pinned. Tap the star beside an app to pin it.</p> : (
        <ol className="grid gap-2">
          {pins.map((a, at) => (
            <li key={a.key} className="flex items-center gap-1.5 rounded-[14px] border border-line bg-card p-2">
              <AppIcon icon={a.icon} tone={a.tone} />
              <span className="long-text min-w-0 flex-1 font-semibold">{a.name}</span>
              <button type="button" className={STEP} disabled={at === 0} aria-label={`Move ${a.name} up`} onClick={() => shiftPin(a.key, -1)}><Icon name="chevronDown" size={ARROW} className="rotate-180" /></button>
              <button type="button" className={STEP} disabled={at === pins.length - 1} aria-label={`Move ${a.name} down`} onClick={() => shiftPin(a.key, 1)}><Icon name="chevronDown" size={ARROW} /></button>
              <PinButton app={a} />
            </li>
          ))}
        </ol>
      )}
      {hidden.length > 0 && (
        <>
          <h3>Hidden apps</h3>
          <ul className="grid gap-2">
            {hidden.map((a) => (
              <li key={a.key} className="flex items-center gap-3 rounded-[14px] border border-line bg-card p-2">
                <AppIcon icon={a.icon} tone={a.tone} /><span className="long-text min-w-0 flex-1 font-semibold">{a.name}</span>
                <Button size="sm" aria-label={`Show ${a.name} again`} onClick={() => setHidden(a.key, false)}>Show again</Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
