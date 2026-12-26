"use client";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { useCheckInQueue } from "./day-use-check-in-queue";
import { useQrCamera } from "./day-use-qr-camera";

// Gate check-in: type a back number or entry code, or scan the rider's entry QR with the camera.
export function DayCheckInBox({ eventId }: { eventId: string }) {
  const [code, setCode] = useState("");
  const { add, waiting, notes, busy } = useCheckInQueue(eventId);
  const input = useRef<HTMLInputElement>(null);
  const canScan = useBrowserValue(() => Boolean(navigator.mediaDevices?.getUserMedia), false);
  const camera = useQrCamera(add);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code.trim()) add(code.trim());
    setCode("");
    input.current?.focus();
  };
  return (
    <div className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <form onSubmit={submit} className="grid gap-3">
        <div className="field">
          <label htmlFor="ci-code">Back number or entry code</label>
          <input id="ci-code" ref={input} value={code} onChange={(e) => setCode(e.target.value)} required autoComplete="off" autoCapitalize="characters"
            className="input min-h-16 text-[24px] font-bold num" aria-describedby="ci-hint" />
          <p className="hint" id="ci-hint">The entry code is the 8-letter code on the rider&apos;s entry and under its QR.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" aria-busy={busy}>{busy ? "Checking…" : "Check in"}</Button>
          {canScan && <Button variant="secondary" icon="camera" onClick={camera.toggle}>{camera.scanning ? "Stop camera" : "Scan QR"}</Button>}
        </div>
      </form>
      {!canScan && <p className="text-[15px] text-muted">This browser can&apos;t open the camera. Type the code instead.</p>}
      {camera.message && <p role="alert" className="text-[15px] font-semibold">{camera.message}</p>}
      {camera.scanning && <video ref={camera.video} muted playsInline aria-label="Camera view for scanning" className="aspect-video w-full rounded-[12px] bg-ink object-cover" />}
      {waiting > 0 && !busy && (
        <p className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-3 font-semibold"><span>Saved on this phone, waiting for signal:</span> <span className="num">{waiting}</span></p>
      )}
      <div role="status" aria-live="polite" className={cx(notes.length ? "grid gap-2" : "sr-only")}>
        {notes.map((n, i) => (
          <p key={i} className={cx("flex items-start gap-2 rounded-[12px] border px-3 py-3 text-[17px] font-semibold", n.ok ? "border-[#B9D8BF] bg-ok-soft" : "border-[#E7B8B1] bg-error-soft")}>
            <Icon name={n.ok ? "check" : "alert"} className={cx("mt-0.5 shrink-0", n.ok ? "text-ok" : "text-error")} />{n.message}
          </p>
        ))}
      </div>
    </div>
  );
}
