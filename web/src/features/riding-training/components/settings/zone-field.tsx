"use client";
import { useId, useState } from "react";
import { Field, Select } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { ZONE_CHOICES_M, zoneWords } from "../../domain/ride-settings";
import type { Units } from "../../domain/ride-words";

const WAIT_MS = 20_000;

/** The hidden circle: keep it, move it to where the phone is now, or clear it. */
export function ZoneField({ zoneM, units }: { zoneM: number | null; units: Units }) {
  const id = useId();
  const [mode, setMode] = useState(zoneM === null ? "off" : "keep");
  const [at, setAt] = useState<{ lat: number; lng: number } | null>(null);
  const [say, setSay] = useState("");
  const sizes = zoneM === null || ZONE_CHOICES_M.includes(zoneM) ? ZONE_CHOICES_M : [...ZONE_CHOICES_M, zoneM].sort((a, b) => a - b);

  function find() {
    if (!navigator.geolocation) { setSay("This device can't tell where you are."); return; }
    setSay("Finding you…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setAt({ lat: p.coords.latitude, lng: p.coords.longitude }); setSay("Got your position. Save to hide the circle around it."); },
      () => setSay("We couldn't get your position. Allow location for this site and try again."),
      { enableHighAccuracy: true, timeout: WAIT_MS },
    );
  }
  return (
    <fieldset className="grid gap-3">
      <legend className="text-[17px] font-semibold">Hidden zone</legend>
      <p className="text-[15px] text-muted">Other members never see the part of your line inside this circle. Your horse&apos;s people, and a linked parent, still see the whole line.</p>
      <p className="font-semibold">{zoneM === null ? "No hidden zone set." : `A hidden zone is set, ${zoneWords(zoneM, units)} around your spot.`}</p>
      <Field label="Zone" htmlFor={`${id}-do`}>
        <Select id={`${id}-do`} name="zoneDo" value={mode} onChange={(e) => setMode(e.target.value)}>
          {zoneM === null ? <option value="off">No hidden zone</option> : <option value="keep">Keep it where it is</option>}
          <option value="here">{zoneM === null ? "Set it where I am now" : "Move it to where I am now"}</option>
          {zoneM !== null && <option value="clear">Clear it</option>}
        </Select>
      </Field>
      {mode === "here" && <div><Button type="button" onClick={find}>Find my position</Button></div>}
      <p role="status" aria-live="polite" className={say ? "" : "sr-only"}>{say}</p>
      <input type="hidden" name="lat" value={at?.lat ?? ""} />
      <input type="hidden" name="lng" value={at?.lng ?? ""} />
      {(mode === "here" || mode === "keep") && (
        <Field label="How far around it" htmlFor={`${id}-m`}>
          <Select id={`${id}-m`} name="zoneM" defaultValue={zoneM ?? ZONE_CHOICES_M[1]}>
            {sizes.map((m) => <option key={m} value={m}>{zoneWords(m, units)}</option>)}
          </Select>
        </Field>
      )}
    </fieldset>
  );
}
