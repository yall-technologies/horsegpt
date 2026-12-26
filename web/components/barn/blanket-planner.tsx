"use client";
import { useId, useState, useTransition } from "react";
import Link from "next/link";
import { saveProfileAction, type ActionResult } from "@/app/(app)/tools/blankets/actions";
import { Field, FormNote, Select, TextInput } from "@/components/care/fields";
import { Badge, Button, Icon } from "@core/ui";
import { barnTonight, DEFAULT_PROFILE, matchBlanket, planWeek, weatherInput, type AgeGroup, type BlanketAdvice, type Clip, type Condition, type ForecastDay, type ForecastLike, type HorseProfile, type OwnBlanket, type Runs } from "@/lib/blanket";
import { formatTemp, type TempUnit } from "@/lib/units";
import { HorseOptions } from "@/components/horses/horse-options";

export type PlannerHorse = { id: string; name: string; profile: HorseProfile; saved: boolean };
type Forecast = ForecastLike & { days: (ForecastDay & { date: string; name: string })[] };

const SIZE_LB = "text-[16px]";

function Pick({ a, name, note }: { a: BlanketAdvice; name?: string; note?: string }) {
  return (
    <span className="grid gap-0.5">
      <span className="flex flex-wrap items-center gap-2 font-semibold">{a.headline}{a.waterproof && <Badge tone="teal">Waterproof</Badge>}</span>
      {name && <span className="text-[15px]">Use: {name}</span>}
      {note && <span className="text-[14.5px] text-muted">{note}</span>}
    </span>
  );
}

/** A 7-day blanket plan for one horse, the whole barn tonight, and the horse's blanket profile. All recomputed live. */
export function BlanketPlanner({ forecast, horses, blankets, tempUnit = "F", ownProfiles = true }: { forecast: Forecast | null; horses: PlannerHorse[]; blankets: OwnBlanket[]; tempUnit?: TempUnit; ownProfiles?: boolean }) {
  const id = useId();
  const [horseId, setHorseId] = useState(horses[0]?.id ?? "");
  const [edits, setEdits] = useState<Record<string, HorseProfile>>({});
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const horse = horses.find((h) => h.id === horseId) ?? null;
  const profile = horse ? edits[horse.id] ?? horse.profile : DEFAULT_PROFILE;
  const set = (p: Partial<HorseProfile>) => { if (horse) { setEdits({ ...edits, [horse.id]: { ...profile, ...p } }); setNote(null); } else setEdits({ ...edits, "": { ...profile, ...p } }); };
  const prof = horse ? profile : edits[""] ?? DEFAULT_PROFILE;
  const t = (f: number | null) => (f == null ? "?" : formatTemp(f, tempUnit).replace(/\.0 /, " "));
  const plan = forecast ? planWeek(forecast, prof) : [];
  const tw = forecast ? weatherInput(forecast) : null;
  const tonightW = tw ? { tempF: tw.tempF, windMph: tw.windMph, wet: !!tw.wet } : null;
  const barn = tonightW && horses.length ? barnTonight(horses.map((h) => ({ id: h.id, name: h.name, profile: edits[h.id] ?? h.profile })), tonightW, blankets) : [];
  const ownFor = (level: BlanketAdvice["level"], wet: boolean) => (level === "none" ? null : matchBlanket(level, wet, horse?.id ?? "", prof.sizeIn, blankets));

  return (
    <section aria-label="Blanket plan for the week" className="grid content-start gap-4 rounded-[16px] border border-line bg-card p-4 md:p-6">
      <h2 className="text-[19px]">Blanket plan for the week</h2>
      {!forecast ? <p className="text-muted">Save where your barn is (Settings) and the forecast fills in a plan for each day.</p> : (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            {horses.length > 0 && (
              <Field label="Horse" htmlFor={`${id}-h`}>
                <Select id={`${id}-h`} value={horseId} onChange={(e) => { setHorseId(e.target.value); setNote(null); }}>
                  <HorseOptions horses={horses.map((h) => ({ id: h.id, name: `${h.name}${h.saved || saved[h.id] ? "" : " (not set up yet)"}` }))} />
                </Select>
              </Field>
            )}
          </div>
          {ownProfiles && (
            <details className="rounded-[12px] border border-line bg-side p-3" open={!!horse && !horse.saved && !saved[horse.id]}>
              <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-teal">{horse ? `${horse.name}'s blanket profile` : "Horse details"}</summary>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <Field label="Clipped?" htmlFor={`${id}-c`}><Select id={`${id}-c`} value={prof.clipped} onChange={(e) => set({ clipped: e.target.value as Clip })}><option value="none">No, full coat</option><option value="partial">Partly</option><option value="full">Fully clipped</option></Select></Field>
                <Field label="Body condition" htmlFor={`${id}-b`}><Select id={`${id}-b`} value={prof.condition} onChange={(e) => set({ condition: e.target.value as Condition })}><option value="thin">Thin</option><option value="good">Good</option><option value="heavy">Well covered</option></Select></Field>
                <Field label="Age" htmlFor={`${id}-a`}><Select id={`${id}-a`} value={prof.age} onChange={(e) => set({ age: e.target.value as AgeGroup })}><option value="young">Under 3 years</option><option value="adult">3 to 19</option><option value="senior">20 or older</option></Select></Field>
                <Field label="Shelter" htmlFor={`${id}-s`}><Select id={`${id}-s`} value={prof.shelter ? "yes" : "no"} onChange={(e) => set({ shelter: e.target.value === "yes" })}><option value="yes">Shed or windbreak</option><option value="no">None</option></Select></Field>
                <Field label="Runs" htmlFor={`${id}-r`} hint="Does this horse feel the cold more or less than most?"><Select id={`${id}-r`} value={prof.runs} onChange={(e) => set({ runs: e.target.value as Runs })}><option value="cold">Cold (blanket sooner)</option><option value="normal">About normal</option><option value="warm">Warm (blanket later)</option></Select></Field>
                <Field label="Blanket size (inches)" htmlFor={`${id}-z`} hint={<>Center of chest to tail. <Link href="/tools/blankets#size">How to measure</Link></>}>
                  <TextInput id={`${id}-z`} type="number" inputMode="decimal" min={40} max={95} value={prof.sizeIn ?? ""} onChange={(e) => set({ sizeIn: e.target.value === "" ? null : Number(e.target.value) })} placeholder="78" />
                </Field>
              </div>
              {horse && (
                <div className="mt-3 grid gap-2">
                  <FormNote result={note} />
                  <Button variant="primary" icon="check" disabled={pending} className="justify-self-start max-md:w-full"
                    onClick={() => start(async () => { const r = await saveProfileAction(horse.id, prof); setNote(r); if (r.ok) setSaved({ ...saved, [horse.id]: true }); })}>{pending ? "Saving..." : "Save this horse's profile"}</Button>
                </div>
              )}
            </details>
          )}

          <ol className="grid gap-3" aria-label="Day by day">
            {plan.map((d) => {
              const wetM = !!d.morning?.waterproof, wetN = !!d.night?.waterproof;
              const mPick = d.morning ? ownFor(d.morning.level, wetM) : null;
              const nPick = d.night ? ownFor(d.night.level, wetN) : null;
              return (
                <li key={d.date} className="grid gap-2 rounded-[12px] border border-line bg-side p-3" data-testid="plan-day">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-3 font-bold"><span>{d.name}</span><span className="text-[15px] font-normal text-muted">{d.morningF != null ? `morning ${t(d.morningF)}` : ""}{d.highF != null ? `, high ${t(d.highF)}` : ""}{d.nightF != null ? `, night ${t(d.nightF)}` : ""}</span></p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div><p className="text-[14.5px] text-muted">Morning</p>{d.morning ? <Pick a={d.morning} name={mPick?.blanket?.name} note={mPick?.note} /> : <p className="text-muted">No temperature yet.</p>}</div>
                    <div><p className="text-[14.5px] text-muted">Night</p>{d.night ? <Pick a={d.night} name={nPick?.blanket?.name} note={nPick?.note} /> : <p className="text-muted">Not in the forecast yet.</p>}</div>
                  </div>
                  {d.swaps.length > 0 && <ul className="grid gap-1 text-[15.5px]">{d.swaps.map((x) => <li key={x} className="flex items-start gap-2"><Icon name="clock" size={18} className="mt-0.5 shrink-0 text-teal" />{x}</li>)}</ul>}
                  {d.warnings.length > 0 && <ul className="grid gap-1.5">{d.warnings.map((x) => <li key={x} className="flex items-start gap-2 rounded-[10px] border border-gold-line bg-gold-soft p-2 text-[15px]"><Icon name="alert" size={18} className="mt-0.5 shrink-0" />{x}</li>)}</ul>}
                </li>
              );
            })}
          </ol>
          <p className={`${SIZE_LB} text-muted`}>The forecast comes from the National Weather Service and covers about 7 days. Picks use the horse&apos;s profile above and the wind chill where the wind is known.</p>

          {horses.length > 0 && tonightW && (
            <div className="grid gap-2">
              <h3 className="text-[17px] font-bold">Whole barn tonight</h3>
              <ul className="grid gap-2" aria-label="Every horse tonight">
                {barn.map((b) => (
                  <li key={b.id} className="grid gap-0.5 rounded-[12px] border border-line bg-side p-3" data-testid="barn-row">
                    <span className="font-bold">{b.name}</span>
                    <Pick a={b.advice} name={b.pick.blanket?.name} note={b.pick.note} />
                  </li>
                ))}
              </ul>
              <p className="text-[14.5px] text-muted">Tonight plans for {t(tonightW.tempF)}{tonightW.wet ? ", wet" : ", dry"}. Horses without a saved profile are counted as an adult in a full coat: set theirs up above.</p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
