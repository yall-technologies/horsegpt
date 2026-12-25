"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import type { GateRow } from "@/lib/offline/gate-words";
import { saveCheckIn, type GateResult } from "./save-checkin";
import { WaitingCheckIns } from "./waiting-checkins";
import { useBrowserValue } from "@core/ui/use-browser-value";

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };
type DetectorCtor = new (o: { formats: string[] }) => Detector;

// Gate check-in: type a back number or entry code, or scan the rider's entry QR with the camera
// (where the browser can read QR codes itself; otherwise typing is the way).
export function CheckInBox({ eventId, roster }: { eventId: string; roster: GateRow[] }) {
  const [result, run, pending] = useActionState((_: GateResult, f: FormData) => saveCheckIn(eventId, String(f.get("code") ?? ""), roster), null);
  const [code, setCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const canScan = useBrowserValue(() => Boolean(navigator.mediaDevices?.getUserMedia), false);
  const [camMsg, setCamMsg] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);

  // A new check-in result clears the box, unless the next number is already in it (set while rendering, React's pattern for state that follows a prop).
  const [seen, setSeen] = useState(result);
  if (result !== seen) { setSeen(result); if ((result?.ok || result?.kept) && code === result.sent) setCode(""); }
  useEffect(() => { if (result?.ok || result?.kept) input.current?.focus(); }, [result]);

  useEffect(() => {
    if (!scanning) return;
    let stop = false;
    let stream: MediaStream | null = null;
    (async () => {
      try {
        // The browser's own reader where it has one (Chrome, Android); otherwise jsQR (Apache-2.0) reads camera
        // frames on the phone (iPhone Safari has no BarcodeDetector).
        const Ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
        let det: Detector;
        if (Ctor) det = new Ctor({ formats: ["qr_code", "code_128", "code_39"] });
        else {
          const jsQR = (await import("jsqr")).default;
          const cv = document.createElement("canvas");
          det = { detect: async (src) => {
            const v = src as HTMLVideoElement;
            if (!v.videoWidth) return [];
            const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
            cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k);
            const ctx = cv.getContext("2d", { willReadFrequently: true })!;
            ctx.drawImage(v, 0, 0, cv.width, cv.height);
            const img = ctx.getImageData(0, 0, cv.width, cv.height);
            const hit = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
            return hit ? [{ rawValue: hit.data }] : [];
          } };
        }
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        while (!stop) {
          const hits = await det.detect(video.current).catch(() => []);
          if (hits[0]?.rawValue) {
            setCode(hits[0].rawValue);
            setScanning(false);
            setTimeout(() => form.current?.requestSubmit(), 0);
            break;
          }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch {
        setCamMsg("The camera didn't open. Allow the camera for this site, or type the code.");
        setScanning(false);
      }
    })();
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [scanning]);

  return (
    <div className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <form ref={form} action={run} className="grid gap-3">
        <input type="hidden" name="event" value={eventId} />
        <div className="field">
          <label htmlFor="ci-code">Back number or entry code</label>
          <input id="ci-code" ref={input} name="code" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoCapitalize="characters"
            className="input min-h-16 text-[24px] font-bold num" aria-describedby="ci-hint" />
          <p className="hint" id="ci-hint">The entry code is the 8-letter code on the rider&apos;s entry and under its QR.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" disabled={pending} aria-busy={pending}>{pending ? "Checking…" : "Check in"}</Button>
          {canScan && <Button variant="secondary" icon="camera" onClick={() => { setCamMsg(null); setScanning((s) => !s); }}>{scanning ? "Stop camera" : "Scan QR"}</Button>}
        </div>
      </form>
      {!canScan && <p className="text-[15px] text-muted">This browser can&apos;t open the camera. Type the code instead.</p>}
      {camMsg && <p role="alert" className="text-[15px] font-semibold">{camMsg}</p>}
      {scanning && <video ref={video} muted playsInline aria-label="Camera view for scanning" className="aspect-video w-full rounded-[12px] bg-ink object-cover" />}
      <p role="status" aria-live="polite" className={cx(!result && "sr-only", result && "flex items-start gap-2 rounded-[12px] border px-3 py-3 text-[17px] font-semibold",
        result?.ok ? "border-[#B9D8BF] bg-ok-soft" : result ? "border-[#E7B8B1] bg-error-soft" : "")}>
        {result ? <><Icon name={result.ok ? "check" : "alert"} className={cx("mt-0.5 shrink-0", result.ok ? "text-ok" : "text-error")} />{result.message}</> : ""}
      </p>
      <WaitingCheckIns eventId={eventId} />
    </div>
  );
}
