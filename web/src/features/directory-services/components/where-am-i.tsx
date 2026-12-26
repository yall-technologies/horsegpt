"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";

const [TIMEOUT_MS, PLACES] = [10_000, 2];
/** Adds a rough spot (about a mile) to a form, so pros who travel can tell whether it's in reach. It's never shown to them. */
export function WhereAmI() {
  const [at, setAt] = useState<{ lat: string; lng: string } | null>(null);
  const [said, setSaid] = useState("");
  const find = () => {
    if (!("geolocation" in navigator)) return setSaid("This phone can't share a location. Your town and state are enough.");
    setSaid("Finding you…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setAt({ lat: p.coords.latitude.toFixed(PLACES), lng: p.coords.longitude.toFixed(PLACES) }); setSaid("Added. Pros only see your town and state."); },
      () => setSaid("Location is off. Your town and state are enough."), { timeout: TIMEOUT_MS });
  };
  return (
    <div className="grid gap-1">
      {at && <><input type="hidden" name="lat" value={at.lat} /><input type="hidden" name="lng" value={at.lng} /></>}
      <Button size="sm" icon="pin" onClick={find} className="justify-self-start">{at ? "Update where I am" : "Use where I am now"}</Button>
      <p role="status" className="text-[14.5px] text-muted empty:hidden">{said}</p>
    </div>
  );
}
