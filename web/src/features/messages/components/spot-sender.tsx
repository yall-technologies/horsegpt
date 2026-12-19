"use client";
import { useEffect, useState } from "react";
import { useBrowserValue } from "@core/ui/use-browser-value";

const SEND_EVERY_MS = 30_000;

// Sends this phone's spot every 30 seconds while the page is open (live location or a running Check In). Stops when
// the server says the share has ended. Shows a plain line instead of failing when location is off.
export function SpotSender({ id, send }: { id: string; send: (id: string, lat: number, lng: number) => Promise<boolean | void> }) {
  const [note, setNote] = useState<string | null>(null);
  const can = useBrowserValue(() => "geolocation" in navigator, true);
  useEffect(() => {
    if (!can) return;
    let last = 0;
    let stopped = false;
    const watch = navigator.geolocation.watchPosition(async (p) => {
      if (stopped || Date.now() - last < SEND_EVERY_MS) return;
      last = Date.now();
      const r = await send(id, p.coords.latitude, p.coords.longitude);
      if (r === false) { stopped = true; navigator.geolocation.clearWatch(watch); }
    }, () => setNote("Location is off for this site. Turn it on to keep sharing."), { enableHighAccuracy: true });
    return () => navigator.geolocation.clearWatch(watch);
  }, [id, send, can]);
  const line = can ? note : "This phone can't share location.";
  return line ? <p role="status" className="text-[13.5px] text-gold-ink">{line}</p> : null;
}
