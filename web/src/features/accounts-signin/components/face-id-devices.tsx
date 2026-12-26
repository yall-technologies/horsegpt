"use client";
import { useState, useTransition } from "react";
import { Button } from "@core/ui";
import { removePasskey } from "../actions/remove-passkey";
import type { LinkedDevice, PasskeyResult } from "../domain/passkey-types";
import { checkFaceId, linkFaceId } from "./face-id-browser";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US");

/** Your linked devices, with link and remove. */
export function FaceIdDevices({ devices }: { devices: LinkedDevice[] }) {
  const [said, setSaid] = useState<PasskeyResult | null>(null);
  const [busy, start] = useTransition();
  const run = (job: () => Promise<PasskeyResult>) => start(async () => setSaid(await job()));
  const remove = async (id: string) => {
    const check = await checkFaceId();
    return check.ok ? removePasskey(id) : check;
  };
  return (
    <div className="grid gap-3">
      <p className="text-muted">Link this phone or computer, and a payout can only be released after it checks your face or finger. Your face never leaves the device.</p>
      {said && <p role={said.ok ? "status" : "alert"} className={said.ok ? "font-semibold text-ok" : "error-box"}>{said.ok ? "Done." : said.message}</p>}
      {devices.length > 0 && (
        <ul className="grid gap-2">
          {devices.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-line p-3">
              <span><span className="font-semibold">{d.device_label}</span> <span className="text-[14px] text-muted">linked {day(d.created_at)}{d.last_used_at ? `, last used ${day(d.last_used_at)}` : ""}</span></span>
              <Button type="button" variant="secondary" disabled={busy} onClick={() => run(() => remove(d.id))}>Remove<span className="sr-only"> {d.device_label}</span></Button>
            </li>
          ))}
        </ul>
      )}
      <Button type="button" disabled={busy} aria-busy={busy} className="w-full md:w-auto md:justify-self-start" onClick={() => run(() => linkFaceId(devices.length > 0))}>{busy ? "Working…" : "Link this device"}</Button>
    </div>
  );
}
