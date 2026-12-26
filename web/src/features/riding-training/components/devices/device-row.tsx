"use client";
import { startTransition, useActionState, useState } from "react";
import { Button } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { ConfirmButton } from "@core/ui/confirm-button";
import { changeDeviceAction } from "../../actions/device-change";
import type { FormResult } from "../../data/action-shared";
import { mapsLink } from "../../domain/track-math";
import { HorseField } from "./horse-field";

const WAIT_MS = 15_000;
export type DeviceView = { id: string; kind: "strap" | "tag"; label: string; horseId: string | null; seen: string | null; lat: number | null; lng: number | null };

/** The phone's place, or nothing when it can't or won't say. */
const herePlace = () => new Promise<{ lat: number; lng: number } | null>((done) => {
  if (!navigator.geolocation) return done(null);
  navigator.geolocation.getCurrentPosition((p) => done({ lat: p.coords.latitude, lng: p.coords.longitude }), () => done(null), { enableHighAccuracy: true, timeout: WAIT_MS });
});

export function DeviceRow({ d, horses }: { d: DeviceView; horses: { id: string; name: string }[] }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(changeDeviceAction, null);
  const [finding, setFinding] = useState(false);
  const seen = async (fd: FormData) => {
    setFinding(true);
    const at = await herePlace();
    setFinding(false);
    fd.set("do", "seen");
    if (at) { fd.set("lat", String(at.lat)); fd.set("lng", String(at.lng)); }
    startTransition(() => action(fd));
  };
  return (
    <Card className="grid gap-3">
      <h3 className="long-text">{d.label}</h3>
      {d.kind === "tag" && (
        <p className="text-[15px] text-muted">
          {d.seen ? `Last seen ${d.seen}.` : "Not seen yet."}{" "}
          {d.lat !== null && d.lng !== null && <a href={mapsLink(d.lat, d.lng)} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center">Open that place in maps</a>}
        </p>
      )}
      <form action={action} className="grid gap-3">
        <input type="hidden" name="id" value={d.id} />
        <HorseField id={`horse-${d.id}`} horses={horses} value={d.horseId} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" name="do" value="horse" disabled={pending}>Save horse</Button>
          {d.kind === "tag" && <Button type="submit" variant="primary" formAction={seen} disabled={pending || finding}>{finding ? "Finding you…" : "I see it now"}</Button>}
          <ConfirmButton label="Remove" confirmLabel="Tap again to remove" className="btn btn-secondary min-h-12" name="do" value="remove" aria={`Remove ${d.label}`} disabled={pending} />
        </div>
      </form>
      <p role="status" aria-live="polite" className={result ? "font-semibold" : "sr-only"}>{result?.message ?? ""}</p>
    </Card>
  );
}
