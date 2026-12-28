"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { Button } from "@core/ui/button";
import { Field, FormNote, Select, TextInput } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { gpxImportAction } from "../../actions/gpx-import";
import type { FormResult } from "../../data/action-shared";
import { GPX_MAX_BEATS, GPX_MAX_BYTES, GPX_MAX_POINTS, parseGpx } from "../../domain/gpx";
import { thinRoute } from "../../domain/ride-core";

const BYTES_PER_MB = 1_000_000;

/** Reads a GPX file on this phone or computer, then saves it as a ride. */
export function GpxImport({ horses }: { horses: { id: string; name: string }[] }) {
  const [result, setResult] = useState<FormResult>(null);
  const [busy, setBusy] = useState(false);
  const id = useId();
  async function send(fd: FormData) {
    const file = fd.get("file");
    if (!(file instanceof File) || !file.size) return setResult({ ok: false, message: "Pick a file first." });
    if (file.size > GPX_MAX_BYTES) return setResult({ ok: false, message: `That file is too big. The most is ${GPX_MAX_BYTES / BYTES_PER_MB} MB.` });
    setBusy(true);
    try {
      const read = parseGpx(await file.text());
      if (!read.ok) return setResult(read);
      const { points, breaks, beats } = read.ride;
      // A very long file is thinned before sending; pause marks move with the points.
      const scale = Math.min(1, GPX_MAX_POINTS / points.length);
      const every = Math.max(1, Math.ceil(beats.length / GPX_MAX_BEATS));
      setResult(await gpxImportAction({
        horse: String(fd.get("horse") ?? ""), points: thinRoute(points, GPX_MAX_POINTS),
        breaks: breaks.map((b) => Math.floor(b * scale)), beats: beats.filter((_, i) => i % every === 0).map((b) => [b.t, b.bpm]),
      }));
    } catch { setResult({ ok: false, message: "No signal, or the file couldn't be read. Try again." }); } finally { setBusy(false); }
  }
  return (
    <form action={send} className="grid gap-4">
      <h2>Bring in a ride from a file</h2>
      <Field label="GPX file" htmlFor={`${id}-file`} hint="From a watch or another riding app. It needs the time at each point.">
        <TextInput id={`${id}-file`} name="file" type="file" accept=".gpx,application/gpx+xml" required aria-describedby={`${id}-file-hint`} />
      </Field>
      <Field label="Which horse was it" htmlFor={`${id}-horse`}>
        <Select id={`${id}-horse`} name="horse" defaultValue={horses[0]?.id ?? ""}>
          <HorseOptions horses={horses} />
          <option value="">No horse</option>
        </Select>
      </Field>
      <Button type="submit" className="justify-self-start" disabled={busy}>{busy ? "Reading…" : "Bring in ride"}</Button>
      <FormNote result={result} />
      {result?.ok && result.id && <p><Link href={`/ride/${result.id}`}>See the ride</Link></p>}
    </form>
  );
}
