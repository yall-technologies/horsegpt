"use client";
import { useActionState, useRef, useState } from "react";
import type { FormState } from "../domain/form-state";
import { locationShareAction } from "../actions/location-share-action";

const MINUTES_PER_HOUR = 60;
const howLong = (m: number) => m % MINUTES_PER_HOUR === 0
  ? `${m / MINUTES_PER_HOUR} ${m === MINUTES_PER_HOUR ? "hour" : "hours"}` : `${m} minutes`;

// Share where I am: one tap reads the phone's spot, then send a pin or live location for one of Admin's times.
export function NewLocationForm({ threadId, choices }: { threadId: string; choices: number[] }) {
  const [s, run, pending] = useActionState<FormState, FormData>(locationShareAction, {});
  const [spot, setSpot] = useState<{ lat: number; lng: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const clientId = useRef<string | null>(null);
  const locate = () => {
    if (!("geolocation" in navigator)) { setNote("This phone can't share location."); return; }
    setNote("Finding you…");
    navigator.geolocation.getCurrentPosition((p) => { setSpot({ lat: p.coords.latitude, lng: p.coords.longitude }); setNote(null); },
      () => setNote("Location is off for this site. Turn it on in the phone's settings."), { enableHighAccuracy: true });
  };
  return (
    <form action={(f) => { clientId.current ??= crypto.randomUUID(); f.set("client_id", clientId.current); run(f); }} className="grid gap-3">
      <input type="hidden" name="thread" value={threadId} />
      <input type="hidden" name="lat" value={spot?.lat ?? ""} /><input type="hidden" name="lng" value={spot?.lng ?? ""} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <button type="button" onClick={locate} className="btn btn-secondary min-h-12 justify-self-start">{spot ? "Location found" : "Use my location"}</button>
      {note && <p role="status" className="text-muted">{note}</p>}
      <label className="grid gap-1 font-semibold">Name this spot (optional)
        <input name="label" maxLength={200} placeholder="Barn 4, warm-up pen…" className="input min-h-12 font-normal" />
      </label>
      <fieldset className="grid gap-1.5">
        <legend className="mb-1 font-semibold">Share</legend>
        <label className="flex min-h-12 items-center gap-3"><input type="radio" name="minutes" value="0" defaultChecked className="h-5 w-5" />This spot only</label>
        {choices.map((m) => (
          <label key={m} className="flex min-h-12 items-center gap-3"><input type="radio" name="minutes" value={m} className="h-5 w-5" />
            Live for {howLong(m)}</label>
        ))}
      </fieldset>
      <button type="submit" disabled={pending || !spot} className="btn btn-primary min-h-12 justify-self-start">{pending ? "Sending…" : "Send"}</button>
    </form>
  );
}
