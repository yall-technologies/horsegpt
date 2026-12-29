"use client";
import { useEffect, useEffectEvent, useRef, useState } from "react";

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };
type DetectorCtor = new (o: { formats: string[] }) => Detector;
const FRAME_MAX_PX = 640;
const LOOK_EVERY_MS = 250;

// The browser's own reader where it has one (Chrome, Android); otherwise jsQR (Apache-2.0) reads camera
// frames on the phone (iPhone Safari has no BarcodeDetector).
async function detector(): Promise<Detector> {
  const Ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  if (Ctor) return new Ctor({ formats: ["qr_code", "code_128", "code_39"] });
  const jsQR = (await import("jsqr")).default;
  const cv = document.createElement("canvas");
  return { detect: async (src) => {
    const v = src as HTMLVideoElement;
    if (!v.videoWidth) return [];
    const k = Math.min(1, FRAME_MAX_PX / Math.max(v.videoWidth, v.videoHeight));
    cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k);
    const ctx = cv.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(v, 0, 0, cv.width, cv.height);
    const img = ctx.getImageData(0, 0, cv.width, cv.height);
    const hit = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
    return hit ? [{ rawValue: hit.data }] : [];
  } };
}

/** Looks through the back camera until it reads one code. */
export function useQrCamera(onCode: (code: string) => void) {
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const found = useEffectEvent(onCode);
  useEffect(() => {
    if (!scanning) return;
    let stop = false;
    let stream: MediaStream | null = null;
    (async () => {
      try {
        const det = await detector();
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stop || !video.current) { stream.getTracks().forEach((t) => t.stop()); return; }
        video.current.srcObject = stream;
        await video.current.play();
        while (!stop) {
          const hits = await det.detect(video.current).catch(() => []);
          if (hits[0]?.rawValue) {
            setScanning(false);
            found(hits[0].rawValue);
            break;
          }
          await new Promise((r) => setTimeout(r, LOOK_EVERY_MS));
        }
      } catch {
        setMessage("The camera didn't open. Allow the camera for this site, or type the code.");
        setScanning(false);
      }
    })();
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [scanning]);
  const toggle = () => { setMessage(null); setScanning((s) => !s); };
  return { video, scanning, message, toggle };
}
