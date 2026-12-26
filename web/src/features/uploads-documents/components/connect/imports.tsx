"use client";
import { useRouter } from "next/navigation";
import { useActionState, useId, useState } from "react";
import { importCsvAction, type ImportState } from "../../actions/import-csv-action";
import { importGpxRideAction } from "../../actions/import-gpx-ride-action";
import type { FormResult } from "../../domain/connect-actions-shared";
import { Button, Icon, cx } from "@core/ui";
import { Note, Submit } from "@/components/travel/ui";
import { METERS_PER_MILE, parseGpx, type ParsedRide } from "@/lib/travel/gpx";
import { TEMPLATES, templateCsv, type ImportKind } from "@/lib/travel/imports";
import { RouteSketch } from "./route-sketch";
import { FILE, LIST } from "../../config/limits";
import { HorseOptions } from "@/components/horses/horse-options";

/** Short rides (about 10 miles or less) show two decimals. */
const TWO_DECIMALS_UNDER_M = 16_000;

const miles = (m: number) => (m / METERS_PER_MILE).toFixed(m < TWO_DECIMALS_UNDER_M ? 2 : 1);

export function TemplateLink({ kind }: { kind: ImportKind }) {
  return (
    <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(templateCsv(kind))}`} download={TEMPLATES[kind].file} className="inline-flex min-h-11 items-center gap-1 font-semibold">
      <Icon name="file" size={18} />Download the CSV template
    </a>
  );
}

// Pick a CSV, see every row checked, then save the good ones.
export function CsvImport({ kind, what }: { kind: ImportKind; what: string }) {
  const [s, run] = useActionState<ImportState, FormData>(importCsvAction, { kind, step: "start", message: null, ok: false });
  const id = useId();
  return (
    <div className="grid gap-3">
      {s.step !== "preview" && (
        <form action={run} className="grid gap-3" key={s.step === "done" ? "again" : "pick"}>
          <input type="hidden" name="kind" value={kind} />
          <div className="field">
            <label htmlFor={`${id}-file`}>CSV file of {what}</label>
            <input id={`${id}-file`} name="file" type="file" accept=".csv,text/csv" required
              className="input min-h-14 py-3 file:mr-3 file:rounded-[10px] file:border-0 file:bg-soft file:px-3 file:py-1.5 file:font-semibold md:min-h-12" />
          </div>
          <Note result={s.message ? { ok: s.ok, message: s.message } : null} />
          <Submit busy="Checking…" icon="eye" variant="secondary" className="justify-self-start">Check the file</Submit>
        </form>
      )}
      {s.step === "preview" && s.rows && (
        <div className="grid gap-3">
          <Note result={{ ok: s.ok, message: s.message ?? "" }} />
          <div className="max-h-[420px] overflow-auto rounded-[12px] border border-line" tabIndex={0} role="region" aria-label={`Rows in ${s.fileName ?? "the file"}`}>
            <table className="w-full min-w-[560px] border-collapse text-[15px]">
              <thead className="sticky top-0 bg-soft">
                <tr><th scope="col" className="px-2 py-2 text-left">Row</th>{s.headers!.map((h) => <th key={h} scope="col" className="px-2 py-2 text-left">{h}</th>)}<th scope="col" className="px-2 py-2 text-left">Check</th></tr>
              </thead>
              <tbody>
                {s.rows.map((r) => (
                  <tr key={r.line} className={cx("border-t border-line align-top", !r.ok && "bg-error-soft")}>
                    <td className="px-2 py-2 num">{r.line}</td>
                    {r.show.map((c, i) => <td key={i} className="max-w-[220px] truncate whitespace-nowrap px-2 py-2" title={c}>{c}</td>)}
                    <td className="min-w-[240px] px-2 py-2">{r.ok ? <span className="inline-flex items-center gap-1 text-ok"><Icon name="check" size={16} />Ready</span>
                      : <span className="inline-flex items-start gap-1 text-error"><Icon name="alert" size={16} className="mt-0.5 shrink-0" />{r.errors.join(" ")}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2">
            {(s.good ?? 0) > 0 && (
              <form action={run}>
                <input type="hidden" name="kind" value={kind} />
                <input type="hidden" name="step" value="save" />
                <input type="hidden" name="fileName" value={s.fileName ?? ""} />
                <textarea name="csv" defaultValue={s.csv} hidden readOnly />
                <Submit busy="Saving…" icon="check">{`Save ${s.good} ${s.good === 1 ? "row" : "rows"}`}</Submit>
              </form>
            )}
            <form action={run}>
              <input type="hidden" name="kind" value={kind} />
              <input type="hidden" name="step" value="reset" />
              <Submit busy="…" variant="secondary">Pick another file</Submit>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// GPX rides: read in the browser, preview, then save one by one.
type Picked = { file: string; ride: ParsedRide | null; error: string | null; date: string; result: FormResult };
export function GpxImport({ horses, today }: { horses: { id: string; name: string }[]; today: string }) {
  const [picked, setPicked] = useState<Picked[]>([]);
  const [horse, setHorse] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const id = useId();
  const read = async (files: FileList | null) => {
    const out: Picked[] = [];
    for (const f of Array.from(files ?? []).slice(0, LIST.gpxFilesAtOnce)) {
      if (f.size > FILE.rideFileMaxBytes) { out.push({ file: f.name, ride: null, error: "That file is over 25 MB.", date: today, result: null }); continue; }
      try {
        const ride = parseGpx(await f.text());
        out.push({ file: f.name, ride, error: null, date: ride.date && ride.date <= today ? ride.date : today, result: null });
      } catch (e) {
        out.push({ file: f.name, ride: null, error: e instanceof Error ? e.message : "That file couldn't be read.", date: today, result: null });
      }
    }
    setPicked(out);
  };
  const save = async () => {
    setBusy(true);
    const next = [...picked];
    for (let i = 0; i < next.length; i++) {
      const p = next[i];
      if (!p?.ride || p.result?.ok) continue;
      const fd = new FormData();
      fd.set("ride", JSON.stringify({ ...p.ride, date: p.date }));
      fd.set("date", p.date);
      fd.set("horse", horse);
      const r = await importGpxRideAction(null, fd).catch(() => ({ ok: false, message: "Not saved. Check your signal and try again." }));
      next[i] = { ...p, result: r } as Picked;
      setPicked([...next]);
    }
    setBusy(false);
    router.refresh();
  };
  const ready = picked.filter((p) => p.ride && !p.result?.ok).length;
  const saved = picked.filter((p) => p.result?.ok).length;
  return (
    <div className="grid gap-3">
      <div className="field">
        <label htmlFor={`${id}-gpx`}>GPX files (up to 20 at once)</label>
        <input id={`${id}-gpx`} type="file" accept=".gpx,application/gpx+xml,application/xml,text/xml" multiple onChange={(e) => read(e.target.files)}
          className="input min-h-14 py-3 file:mr-3 file:rounded-[10px] file:border-0 file:bg-soft file:px-3 file:py-1.5 file:font-semibold md:min-h-12" />
      </div>
      {picked.length > 0 && (
        <>
          {horses.length > 0 && (
            <div className="field">
              <label htmlFor={`${id}-horse`}>Which horse? (optional)</label>
              <select id={`${id}-horse`} value={horse} onChange={(e) => setHorse(e.target.value)} className="input min-h-14 md:min-h-12">
                <option value="">No horse</option><HorseOptions horses={horses} />
              </select>
            </div>
          )}
          <ul className="grid gap-2" aria-label="Rides to import">
            {picked.map((p, i) => (
              <li key={`${p.file}-${i}`} className="flex flex-wrap gap-3 rounded-[14px] border border-line bg-card p-3">
                {p.ride && <RouteSketch coords={p.ride.route.coordinates.map((c) => [c[0], c[1]] as [number, number])} label={`Route of ${p.ride.name ?? p.file}`} />}
                <div className="grid min-w-0 flex-1 content-start gap-1">
                  <p className="font-semibold long-text">{p.ride?.name ?? p.file}</p>
                  {p.error ? <p role="alert" className="text-error">{p.error}</p> : p.ride && (
                    <>
                      <p className="text-[15px]"><span className="num">{miles(p.ride.distanceM)}</span> miles{p.ride.minutes !== null ? <> · <span className="num">{p.ride.minutes}</span> minutes</> : " · no times in the file"} · <span className="num">{p.ride.points}</span> GPS points</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <label htmlFor={`${id}-d${i}`} className="text-[15px] font-semibold">Date</label>
                        <input id={`${id}-d${i}`} type="date" value={p.date} max={today} disabled={p.result?.ok}
                          onChange={(e) => setPicked(picked.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)))} className="input min-h-11 w-auto" />
                      </div>
                    </>
                  )}
                  {p.result && <Note result={p.result} />}
                </div>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            {ready > 0 && <Button variant="primary" icon="check" disabled={busy} onClick={save}>{busy ? "Saving…" : `Save ${ready} ${ready === 1 ? "ride" : "rides"}`}</Button>}
            {saved > 0 && !busy && <p role="status">{saved} saved. They&rsquo;re in your recent imports below.</p>}
          </div>
        </>
      )}
    </div>
  );
}
