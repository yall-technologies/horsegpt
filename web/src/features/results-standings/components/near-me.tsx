"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import { milesBetween } from "../domain/arena-day";

// Near me (RP-019): on request only, the phone's location picks the event the member is at (within the Admin
// distance), so the board can lead with it. The location never leaves the phone.
type Spot = { id: string; name: string; lat: number | null; lng: number | null };

export function NearMe({ events, miles }: { events: Spot[]; miles: number }) {
  const [msg, setMsg] = useState<string | null>(null);
  const find = () => {
    if (!("geolocation" in navigator)) { setMsg("This phone doesn't share its location with web pages."); return; }
    setMsg("Finding you…");
    navigator.geolocation.getCurrentPosition((p) => {
      const here = { lat: p.coords.latitude, lng: p.coords.longitude };
      const near = events.filter((e) => e.lat != null && e.lng != null)
        .map((e) => ({ e, d: milesBetween(here, { lat: e.lat!, lng: e.lng! }) })).sort((a, b) => a.d - b.d)[0];
      setMsg(near && near.d <= miles ? `You're at ${near.e.name}.` : `None of today's events is within ${miles} miles of you.`);
    }, () => setMsg("Location is off for this site. Turn it on in the phone's settings to use Near me."));
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button onClick={find} icon="pin">Near me</Button>
      {msg ? <p role="status">{msg}</p> : null}
    </div>
  );
}
