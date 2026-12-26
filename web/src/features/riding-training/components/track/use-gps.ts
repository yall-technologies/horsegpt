"use client";
import { useEffect, useRef, useState } from "react";
import { MS_PER_SECOND } from "@core/config/units";
import type { Fix } from "../../domain/tracker-state";

const GPS_WAIT_MS = 20_000;
const POLL_MS = 10_000;
const STALE_MS = 30_000;
type Trouble = "off" | "none" | null;

/** GPS while on is true. saverSeconds > 0: the phone's GPS rests between readings. */
export function useGps(on: boolean, saverSeconds: number, onFix: (f: Fix) => void) {
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [trouble, setTrouble] = useState<Trouble>(null);
  const [speed, setSpeed] = useState<number | null>(null);
  const last = useRef<Fix | null>(null);
  const give = useRef(onFix);
  useEffect(() => { give.current = onFix; }, [onFix]);

  useEffect(() => {
    if (!on || !("geolocation" in navigator)) return;
    let heardAt = 0;
    const got = (p: GeolocationPosition) => {
      const f: Fix = { lng: p.coords.longitude, lat: p.coords.latitude, t: p.timestamp || Date.now(), accuracy: p.coords.accuracy, alt: p.coords.altitude };
      last.current = f;
      heardAt = Date.now();
      setAccuracy(f.accuracy); setTrouble(null); setSpeed(p.coords.speed);
      give.current(f);
    };
    const failed = (e: GeolocationPositionError) => setTrouble(e.code === e.PERMISSION_DENIED ? "off" : "none");
    const how: PositionOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: GPS_WAIT_MS };
    const ask = () => navigator.geolocation.getCurrentPosition(got, failed, how);
    const watch = saverSeconds > 0 ? null : navigator.geolocation.watchPosition(got, failed, how);
    if (watch === null) ask();
    // Some phones stop sending while standing still, so ask again now and then.
    const poll = setInterval(ask, saverSeconds > 0 ? saverSeconds * MS_PER_SECOND : POLL_MS);
    const quiet = setInterval(() => { if (heardAt && Date.now() - heardAt > STALE_MS) { setAccuracy(null); setTrouble((t) => t ?? "none"); } }, POLL_MS);
    return () => { if (watch !== null) navigator.geolocation.clearWatch(watch); clearInterval(poll); clearInterval(quiet); };
  }, [on, saverSeconds]);

  return { accuracy: on ? accuracy : null, trouble, speed, last };
}
