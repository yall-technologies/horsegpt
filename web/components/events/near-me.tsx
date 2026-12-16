"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";

// "Near me": asks the browser for the member's location once and fills the search form's lat/lng.
// Nothing is stored; the numbers go in the address of the search only.
export function NearMe({ formId, on }: { formId: string; on: boolean }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (lat: string, lng: string) => {
    const form = document.getElementById(formId) as HTMLFormElement | null;
    if (!form) return;
    (form.elements.namedItem("lat") as HTMLInputElement).value = lat;
    (form.elements.namedItem("lng") as HTMLInputElement).value = lng;
    form.requestSubmit();
  };
  if (on) return <Button variant="secondary" size="sm" onClick={() => set("", "")}>Clear near me</Button>;
  return (
    <div className="grid gap-1">
      <Button variant="secondary" size="sm" icon="pin" disabled={busy} aria-busy={busy} onClick={() => {
        if (!("geolocation" in navigator)) { setMsg("This browser can't share your location. Pick a state instead."); return; }
        setBusy(true);
        navigator.geolocation.getCurrentPosition(
          (p) => { setBusy(false); set(p.coords.latitude.toFixed(4), p.coords.longitude.toFixed(4)); },
          () => { setBusy(false); setMsg("Location is off for this site. Turn it on in your browser, or pick a state."); },
          { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 });
      }}>{busy ? "Finding you…" : "Near me"}</Button>
      {msg && <p role="alert" className="text-[14.5px]">{msg}</p>}
    </div>
  );
}
