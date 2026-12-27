"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { checkLoad, type LoadCheck as Sums } from "../domain/load";

const lb = (n: number) => `${n.toLocaleString("en-US")} lb`;
const HORSE_MAX = 3000, GEAR_MAX = 20000, HORSES_MAX = 40;
const MISSING: Record<Sums["missing"][number], string> = {
  trailer_empty: "the trailer's empty weight", trailer_max: "the most the trailer may weigh", truck_tow: "what the truck can tow", horse_weights: "what a horse weighs",
};
const amount = (s: string, max: number) => { const n = Number(s.replace(/,/g, "")); return s.trim() && Number.isFinite(n) && n >= 0 && n <= max ? n : null; };

/** Sums on the numbers from the plates. It never says a rig is safe, only whether it is over. */
export function LoadCheck({ horses, emptyLb, maxLb, towLb, trailerId }: { horses: number; emptyLb: number | null; maxLb: number | null; towLb: number | null; trailerId: string }) {
  const [count, setCount] = useState(String(horses));
  const [each, setEach] = useState("");
  const [gear, setGear] = useState("");
  const id = useId();
  const n = amount(count, HORSES_MAX) ?? 0, horse = amount(each, HORSE_MAX);
  const r = checkLoad({ emptyLb, maxLb }, towLb, horse === null ? [] : [n * horse], amount(gear, GEAR_MAX) ?? 0, horse === null ? n : 0);
  const over = r.overTrailer !== null || r.overTruck !== null;
  return (
    <details className="rounded-[16px] border border-line bg-card px-4 py-1">
      <summary className="min-h-12 cursor-pointer content-center font-semibold">Check the load</summary>
      <div className="grid gap-3 py-2">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Horses on board" htmlFor={`${id}c`}><TextInput id={`${id}c`} inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} /></Field>
          <Field label="One horse, in pounds" htmlFor={`${id}h`}><TextInput id={`${id}h`} inputMode="numeric" value={each} onChange={(e) => setEach(e.target.value)} /></Field>
          <Field label="Tack, hay and water, in pounds" htmlFor={`${id}g`}><TextInput id={`${id}g`} inputMode="numeric" value={gear} onChange={(e) => setGear(e.target.value)} /></Field>
        </div>
        <div role="status" className="grid gap-1">
          {(emptyLb !== null || horse !== null) && <p><span className="font-semibold">Loaded trailer:</span> {lb(r.loadedLb)}{r.missing.includes("trailer_empty") ? ", without the trailer itself" : ""}</p>}
          {r.overTrailer !== null && <p className="font-semibold text-error">{lb(r.overTrailer)} over what the trailer may weigh. Take weight off.</p>}
          {r.overTruck !== null && <p className="font-semibold text-error">{lb(r.overTruck)} over what the truck can tow. Use a bigger truck or a lighter load.</p>}
          {!over && r.missing.length === 0 && <p className="font-semibold">Under both limits on these numbers. Check tongue weight and axle ratings too.</p>}
          {r.missing.length > 0 && <p className="text-muted">Still needed: {r.missing.map((m) => MISSING[m]).join(", ")}.</p>}
        </div>
        <p><Link href={`/travel/rigs/${trailerId}`} className="inline-flex min-h-11 items-center font-semibold">Trailer weights</Link></p>
      </div>
    </details>
  );
}
