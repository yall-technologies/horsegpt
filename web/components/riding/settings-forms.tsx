"use client";
import { SureButton } from "@core/ui/confirm-button";
import { useActionState, useId, useState } from "react";
import { saveBarnAction, saveUnitsAction } from "@features/accounts-signin";
import { Field, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui";
import { cx } from "@core/ui/cx";
import { UNIT_LABELS, type Units } from "@/lib/units";
import { Note } from "./dialog";

// Units: four choices, saved for the member and used on every screen.
export function UnitsForm({ units }: { units: Units }) {
  const [r, action, pending] = useActionState(saveUnitsAction, null);
  const [u, setU] = useState(units);
  const groups = (Object.keys(UNIT_LABELS) as (keyof Units)[]).map((k) => ({ k, opts: Object.entries(UNIT_LABELS[k]) as [string, string][] }));
  const title = { weight: "Weight", height: "Horse height", distance: "Distance", temp: "Temperature" };
  return (
    <form action={action} className="grid gap-5">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => setU({ weight: "lb", height: "hh", distance: "mi", temp: "F" })}>All US units</Button>
        <Button size="sm" onClick={() => setU({ weight: "kg", height: "cm", distance: "km", temp: "C" })}>All metric</Button>
      </div>
      {groups.map(({ k, opts }) => (
        <fieldset key={k} className="grid gap-2">
          <legend className="mb-1 font-semibold">{title[k]}</legend>
          <div className="grid grid-cols-2 gap-1 rounded-[14px] border border-line bg-soft p-1">
            {opts.map(([v, label]) => (
              <label key={v} className={cx("flex min-h-12 cursor-pointer items-center justify-center rounded-[10px] px-3 text-center text-[15px] font-semibold has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-teal",
                u[k] === v ? "bg-card text-ink shadow-sm ring-1 ring-line" : "text-muted hover:text-ink")}>
                <input type="radio" name={k} value={v} checked={u[k] === v} onChange={() => setU({ ...u, [k]: v })} className="sr-only" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <Note r={r} />
      <Button type="submit" variant="primary" disabled={pending} className="justify-self-start max-md:w-full max-md:justify-self-stretch">{pending ? "Saving..." : "Save units"}</Button>
    </form>
  );
}

// Where the barn is: a US ZIP or town (looked up), the phone's location, or latitude and longitude.
export function BarnForm({ current }: { current: { label: string; lat: number; lon: number } | null }) {
  const id = useId();
  const [r, action, pending] = useActionState(saveBarnAction, null);
  const [geo, setGeo] = useState<{ lat: string; lon: string } | null>(null);
  const [geoMsg, setGeoMsg] = useState<string | null>(null);
  const [exact, setExact] = useState(false);
  const useMine = () => {
    if (!navigator.geolocation) return setGeoMsg("This browser can't share its location. Type a ZIP code instead.");
    setGeoMsg("Finding you...");
    navigator.geolocation.getCurrentPosition(
      (p) => { setGeo({ lat: p.coords.latitude.toFixed(4), lon: p.coords.longitude.toFixed(4) }); setExact(true); setGeoMsg("Found. Tap Save barn location."); },
      () => setGeoMsg("Location is off or was not allowed. Type a ZIP code instead."),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    );
  };
  return (
    <div className="grid gap-4">
      {current && (
        <p className="rounded-[12px] border border-line bg-side px-3 py-2">Saved: <span className="font-semibold">{current.label}</span> <span className="num text-muted">({current.lat.toFixed(3)}, {current.lon.toFixed(3)})</span></p>
      )}
      <form action={action} className="grid gap-4">
        {!exact ? (
          <Field label="US ZIP code or town" htmlFor={`${id}-q`} hint="For example: 76086, or Weatherford, TX">
            <TextInput id={`${id}-q`} name="q" autoComplete="postal-code" maxLength={120} />
          </Field>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Latitude" htmlFor={`${id}-lat`}><TextInput id={`${id}-lat`} name="lat" inputMode="decimal" defaultValue={geo?.lat ?? ""} key={`lat${geo?.lat}`} /></Field>
            <Field label="Longitude" htmlFor={`${id}-lon`}><TextInput id={`${id}-lon`} name="lon" inputMode="decimal" defaultValue={geo?.lon ?? ""} key={`lon${geo?.lon}`} /></Field>
            <Field label="Name for this place" htmlFor={`${id}-label`} className="col-span-2"><TextInput id={`${id}-label`} name="label" maxLength={120} placeholder="My barn" /></Field>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon="pin" onClick={useMine}>Use my phone&apos;s location</Button>
          <Button size="sm" variant="ghost" onClick={() => setExact(!exact)}>{exact ? "Type a ZIP or town instead" : "Type latitude and longitude"}</Button>
        </div>
        {geoMsg && <p role="status" className="text-[15px] text-muted">{geoMsg}</p>}
        <Note r={r} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" disabled={pending} className="max-md:w-full">{pending ? "Saving..." : "Save barn location"}</Button>
          {current && <SureButton type="submit" name="clear" value="1" variant="danger" className="max-md:w-full">Remove location</SureButton>}
        </div>
      </form>
      <p className="text-[14.5px] text-muted">Weather comes from the US National Weather Service, so it works for barns in the United States only. Place search uses <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>.</p>
    </div>
  );
}
