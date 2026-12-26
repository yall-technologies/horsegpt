"use client";
import { useId, useState } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui";
import { whereAmI } from "./where-am-i";

const PLACES = 6;

/** Where something is: stand there and tap, or type it. */
export function SpotField({ label, hint, lat, lng }: { label: string; hint?: string; lat: string; lng: string }) {
  const id = useId();
  const [spot, setSpot] = useState({ lat, lng });
  const [note, setNote] = useState("");
  const [looking, setLooking] = useState(false);
  const here = async () => {
    setLooking(true);
    const at = await whereAmI();
    setLooking(false);
    if (!at) { setNote("This phone didn't share where it is. Allow location for this site, or type the numbers."); return; }
    setSpot({ lat: at.lat.toFixed(PLACES), lng: at.lng.toFixed(PLACES) });
    setNote(`Got it, within about ${at.feet} feet.`);
  };
  return (
    <fieldset className="grid gap-3 rounded-[12px] border border-line p-3.5">
      <legend className="px-1 font-semibold">{label}</legend>
      {hint && <p className="hint">{hint}</p>}
      <Button icon="pin" onClick={here} disabled={looking} className="justify-self-start max-md:w-full">{looking ? "Looking..." : "Use where I'm standing"}</Button>
      <div className="grid grid-cols-2 gap-3">
        <Field label="North or south" htmlFor={`${id}-a`}><TextInput id={`${id}-a`} name="lat" inputMode="decimal" value={spot.lat} onChange={(e) => setSpot({ ...spot, lat: e.target.value })} placeholder="32.2207" /></Field>
        <Field label="East or west" htmlFor={`${id}-b`}><TextInput id={`${id}-b`} name="lng" inputMode="decimal" value={spot.lng} onChange={(e) => setSpot({ ...spot, lng: e.target.value })} placeholder="-98.2023" /></Field>
      </div>
      <p role="status" className="text-[15px] text-muted empty:hidden">{note}</p>
    </fieldset>
  );
}
