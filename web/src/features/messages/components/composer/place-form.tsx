"use client";
import { useState } from "react";
import { Button } from "@core/ui";
import type { ChatCard } from "../../domain/types";

const NAME_MAX = 120;
/** A pin of where the member stands, sent once. It never follows them. */
export function PlaceForm({ onPick }: { onPick: (c: Partial<ChatCard>) => void }) {
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const send = () => {
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => onPick({ kind: "place", title: title.trim() || "Pinned place", lat: coords.latitude, lng: coords.longitude }),
      () => { setBusy(false); setProblem("Your phone didn't give a location. Allow it for this site, then try again."); },
      { enableHighAccuracy: true },
    );
  };
  return (
    <div className="grid gap-4">
      <p>This sends one pin of where you are now. It doesn&rsquo;t follow you.</p>
      <div className="field"><label htmlFor="place-name">Name the place (optional)</label><input id="place-name" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={NAME_MAX} placeholder="For example: Barn 4, stall 12" className="input" /></div>
      {problem ? <p role="alert" className="error-box">{problem}</p> : null}
      <Button variant="primary" icon="pin" disabled={busy} onClick={send}>{busy ? "Finding you…" : "Send this place"}</Button>
    </div>
  );
}
