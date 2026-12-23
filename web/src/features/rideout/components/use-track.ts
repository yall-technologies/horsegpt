"use client";
import { useEffect, useRef, useState } from "react";
import type { GpsPoint } from "../domain/trail-gps";

const MAX_ACCURACY_M = 50;

// Follows the phone's location from start to stop. Loose fixes are skipped so standing still adds no miles.
export function useTrack() {
  const [points, setPoints] = useState<GpsPoint[]>([]);
  const [riding, setRiding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const watch = useRef<number | null>(null);

  function stop() {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
    setRiding(false);
  }

  function start() {
    if (!("geolocation" in navigator)) { setError("This phone can't share its location."); return; }
    setPoints([]);
    setError(null);
    setRiding(true);
    watch.current = navigator.geolocation.watchPosition(
      ({ coords }) => {
        if (coords.accuracy <= MAX_ACCURACY_M) setPoints((p) => [...p, { lat: coords.latitude, lng: coords.longitude }]);
      },
      (e) => {
        if (e.code !== e.PERMISSION_DENIED) return;
        setError("Location is off. Turn it on for this site in your phone's settings.");
        stop();
      },
      { enableHighAccuracy: true },
    );
  }

  useEffect(() => () => { if (watch.current !== null) navigator.geolocation.clearWatch(watch.current); }, []);
  return { points, riding, error, start, stop };
}
