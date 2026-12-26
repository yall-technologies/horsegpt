"use client";
import Link from "next/link";
import { useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import type { Choice, PlanInitial } from "./plan-initial";

const NAME_MAX = 120;

/** Which horses are going and which trailer they ride in. */
export function PlanLoadFields({ initial, horses, trailers }: { initial: PlanInitial; horses: Choice[]; trailers: Choice[] }) {
  const [trailer, setTrailer] = useState(initial.trailerId ?? "");
  const going = new Set(initial.horseIds);
  return (
    <>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Horses going</legend>
        {horses.length === 0 ? (
          <p className="text-muted">No horses on your list yet. You can still plan the trip. <Link href="/horses">Add a horse</Link></p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {horses.map((h) => (
              <li key={h.id}>
                <label className="flex min-h-12 items-center gap-3 rounded-[12px] border border-line bg-card px-3">
                  <input type="checkbox" name="horse" value={h.id} defaultChecked={going.has(h.id)} className="h-5 w-5 accent-[var(--color-teal)]" />
                  <span className="long-text">{h.name}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </fieldset>
      <Field label="Trailer (optional)" htmlFor="trailer">
        <Select id="trailer" name="trailer" value={trailer} onChange={(e) => setTrailer(e.target.value)}>
          <option value="">No trailer picked</option>
          {trailers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          <option value="new">Add a trailer…</option>
        </Select>
      </Field>
      {trailer === "new" && (
        <Field label="New trailer name" htmlFor="trailerName" hint="It's saved with your equipment for next time.">
          <TextInput id="trailerName" name="trailerName" maxLength={NAME_MAX} required aria-describedby="trailerName-hint" />
        </Field>
      )}
    </>
  );
}
