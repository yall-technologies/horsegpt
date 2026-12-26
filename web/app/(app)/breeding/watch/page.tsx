import type { Metadata } from "next";
import Link from "next/link";
import { shortDate, timeIn, todayIn, ymdIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { breedingRules } from "@features/breeding-stallions/server";
import { dueFrom } from "@/lib/breeding/dates";
import {
  CHECK_HOURS, FOAL_WATCH_SOURCES, VET_LINE, nextCheckAt, readiness, signWords, watchFromRecords, watchGroup, type Level,
} from "@/lib/breeding/foal-watch";
import { boardItem, listBreedingRecords, listBreedings, myHorses, myStallions, recordsFor, type BoardItem, type BreedingRecord } from "@/lib/data/breeding";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { SourceChip } from "@core/ui/source";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm, QuickSigns } from "@/components/breeding/action-form";
import { Disclosure, GuidanceNote } from "@/components/breeding/bits";
import { logSignsAction, nightSettingsAction } from "../actions-foal";

import { need } from "@core/data/need";
export const metadata: Metadata = { title: "Foal watch" };

const TONE: Record<Level, "neutral" | "warn" | "danger"> = { far: "neutral", close: "warn", likely: "danger" };
const SRC_NUM = Object.fromEntries(FOAL_WATCH_SOURCES.map((s, i) => [s.id, i + 1]));

// Foal watch: every mare of mine in the foal-watch window  or past her due date, what her signs say,
// and the one-tap places to log a sign and set night checks. Mares due soon are listed as coming up.
export default async function FoalWatchPage() {
  const tz = await getTz();
  const today = todayIn(tz);
  const [all, horses, stallions, rules] = await Promise.all([listBreedings(), myHorses(), myStallions(), breedingRules()]);
  const mine = new Set([...horses.rows, ...stallions.rows].map((h) => h.id));
  const records = await listBreedingRecords([...mine]);
  const items = all.rows.map((b) => boardItem(b, records.rows, mine, today, rules)).filter((i) => i.side === "mare" && i.count);
  const watch = items.filter((i) => watchGroup(i.count, rules.watchDays) === "watch").sort((a, b) => (a.count!.daysToDue - b.count!.daysToDue));
  const soon = items.filter((i) => watchGroup(i.count, rules.watchDays) === "soon").sort((a, b) => (a.count!.daysToDue - b.count!.daysToDue));
  const now = new Date();
  const anyMare = horses.rows.length > 0;

  return (
    <div className="mx-auto grid max-w-[1000px] gap-6">
      <p><Link href="/breeding" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Breeding</Link></p>
      <PageHeader title="Foal watch" sub="Mares close to foaling: log what you see and know how close she is." />
      {all.state === "error" ? <ErrorState title="Your breedings can't be read right now" body="Nothing is lost. Try again in a minute." />
        : all.state === "missing" ? <EmptyState icon="heart" title="Breeding records aren't switched on yet" body="They're being set up. Your horses and care records are safe." action={{ label: "See my horses", href: "/horses" }} />
        : (
          <>
            <aside aria-labelledby="vet-h" className="rounded-[16px] border border-error-line bg-error-soft px-4 py-3 md:px-5">
              <h2 id="vet-h" className="sr-only">When to call your vet</h2>
              <p className="long-text">{VET_LINE}
                {[1, 2].map((n) => <SourceChip key={n} source={{ id: n, label: need(FOAL_WATCH_SOURCES[n - 1], "FOAL_WATCH_SOURCES[n - 1]").label, href: need(FOAL_WATCH_SOURCES[n - 1], "FOAL_WATCH_SOURCES[n - 1]").href }} />)}</p>
            </aside>

            {!watch.length && !soon.length && (
              <EmptyState icon="heart" title="No mares on foal watch right now"
                body={items.length || all.rows.length ? `A mare shows here from ${rules.typical - rules.early} days before her due date. Mares due within ${rules.watchDays} days show as coming up.` : anyMare ? "Track a breeding and HorseGPT counts down to the due date and starts the foal watch before it." : "Add your mare to My horses first, then track her breeding."}
                action={anyMare ? { label: "Track a breeding", href: "/breeding/new" } : { label: "Add a horse", href: "/horses" }} />
            )}

            {watch.length > 0 && (
              <section aria-labelledby="on-h" className="grid gap-4">
                <h2 id="on-h">On watch ({watch.length})</h2>
                <ul className="grid gap-4">{watch.map((it) => <li key={it.breeding.id}><MareCard it={it} records={records.rows} now={now} tz={tz} today={today} /></li>)}</ul>
              </section>
            )}

            {soon.length > 0 && (
              <section aria-labelledby="soon-h" className="grid gap-3">
                <h2 id="soon-h">Coming up</h2>
                <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
                  {soon.map((it) => {
                    const lb = it.lastBredOn!;
                    return (
                      <li key={it.breeding.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
                        <div className="min-w-0">
                          <p className="font-semibold long-text">{it.mareLabel}</p>
                          <p className="text-[15px] text-muted num">{it.count!.words} · foal watch from {shortDate(dueFrom(lb, rules).foalWatch, today)}</p>
                        </div>
                        <Link href={`/breeding/${it.breeding.id}`} className="inline-flex min-h-11 items-center font-semibold">Open her timeline</Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            <GuidanceNote>Signs and numbers vary from mare to mare. Use this to know when to look, and let your vet&apos;s plan come first.</GuidanceNote>
            <section aria-labelledby="src-h" className="grid gap-1 text-[15px] text-muted">
              <h2 id="src-h" className="text-[17px]">Where the numbers come from</h2>
              <ol className="grid gap-1">
                {FOAL_WATCH_SOURCES.map((s, i) => (
                  <li key={s.id} className="long-text"><span className="num">{i + 1}. </span><a href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a>: {s.supports}</li>
                ))}
              </ol>
            </section>
          </>
        )}
    </div>
  );
}

function MareCard({ it, records, now, tz, today }: { it: BoardItem; records: BreedingRecord[]; now: Date; tz: string; today: string }) {
  const b = it.breeding;
  const c = it.count!;
  const w = watchFromRecords(recordsFor(records, b.id));
  const r = readiness(w.logs, now);
  const last = w.logs[0] ?? null;
  const lastDay = last ? ymdIn(last.at, tz) : null;
  const when = last && lastDay ? `${lastDay === today ? "today" : shortDate(lastDay, today)} at ${timeIn(last.at, tz)}` : null;
  const next = w.everyHours ? nextCheckAt(r.lastAt, w.everyHours, now) : null;
  const id = b.id.slice(0, 8);
  const open = r.level !== "far";
  return (
    <Card className="grid gap-4" id={`mare-${b.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[22px] long-text"><Link href={`/breeding/${b.id}`} className="text-ink no-underline hover:underline">{it.mareLabel}</Link></h3>
          <p className="text-[19px] font-bold num">{c.words}</p>
          <p className="text-[15px] text-muted num">Day {c.daysPregnant} · {c.phaseWords}</p>
        </div>
        <Badge tone={TONE[r.level]}>{r.level === "far" ? "Not close yet" : r.level === "close" ? "Getting close" : "Likely soon"}</Badge>
      </div>

      <div className="grid gap-1 rounded-[12px] border border-line bg-side px-3 py-3" aria-label={`${it.mareLabel}: readiness`} role="group">
        <p className="text-[17px] font-semibold">{r.words}</p>
        <ul className="list-disc pl-5 text-[15px]">{r.reasons.map((x) => <li key={x}>{x}</li>)}</ul>
        {r.sourceIds.length > 0 && <p className="text-[14px] text-muted">Sources {r.sourceIds.map((sid) => { const s = FOAL_WATCH_SOURCES.find((x) => x.id === sid)!; return <SourceChip key={sid} source={{ id: (SRC_NUM[sid] ?? 0), label: s.label, href: s.href }} />; })}</p>}
        <p className="mt-1 text-[15px]"><span className="text-muted">Last sign logged: </span>
          {last ? <span className="font-semibold">{signWords(last.signs)}</span> : <span className="font-semibold">none yet</span>}{when ? <span className="num"> · {when}</span> : null}</p>
      </div>

      <div className="grid gap-2">
        <p className="font-semibold">Log what you see</p>
        <QuickSigns action={logSignsAction} breedingId={b.id} options={[["udder", "Udder fuller"], ["waxed", "Waxed"], ["milk", "Milk dripping"], ["restless", "Restless"], ["nothing", "Nothing new"]]} />
      </div>

      <Disclosure summary="Log signs with details" id={`signs-${id}`}>
        <ActionForm action={logSignsAction} submit="Save signs" hidden={{ breeding: b.id }}>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Udder" htmlFor={`u-${id}`}><Select id={`u-${id}`} name="udder" defaultValue="">
              <option value="">No change</option><option value="none">Not filling</option><option value="filling">Filling</option><option value="full">Full</option><option value="tight_shiny">Tight and shiny</option></Select></Field>
            <Field label="Milk" htmlFor={`m-${id}`}><Select id={`m-${id}`} name="milk" defaultValue="">
              <option value="">No change</option><option value="none">No milk</option><option value="dripping">Dripping</option><option value="streaming">Streaming</option></Select></Field>
          </div>
          <fieldset className="grid gap-1">
            <legend className="mb-1 font-semibold">Also seen</legend>
            {([["waxed", "Teats waxed (beads or a waxy cap on the ends)"], ["relaxed", "Tailhead and vulva relaxed"], ["restless", "Restless, sweating or pawing"]] as const).map(([n, l]) => (
              <label key={n} className="flex min-h-12 items-center gap-3"><input type="checkbox" name={n} className="h-6 w-6" />{l}</label>
            ))}
          </fieldset>
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="Milk calcium or hardness strip (ppm)" htmlFor={`ca-${id}`} hint="From a milk test kit or a water-hardness strip."><TextInput id={`ca-${id}`} name="calcium_ppm" inputMode="numeric" maxLength={5} aria-describedby={`ca-${id}-hint`} /></Field>
            <Field label="Milk pH" htmlFor={`ph-${id}`}><TextInput id={`ph-${id}`} name="ph" inputMode="decimal" maxLength={4} placeholder="6.4" /></Field>
            <Field label="Temperature (°F)" htmlFor={`t-${id}`}><TextInput id={`t-${id}`} name="temp_f" inputMode="decimal" maxLength={5} placeholder="100.5" /></Field>
          </div>
          <Field label="Note" htmlFor={`n-${id}`}><TextArea id={`n-${id}`} name="note" maxLength={500} /></Field>
        </ActionForm>
      </Disclosure>

      <Disclosure summary={w.everyHours ? `Night checks: every ${w.everyHours} hour${w.everyHours === 1 ? "" : "s"}` : "Night checks and camera link"} open={open} id={`night-${id}`}>
        <div className="grid gap-3">
          {next && <p className="text-[19px] font-bold num">{next.now ? "Check now" : `Next check about ${timeIn(next.at, tz)}`}</p>}
          {!w.everyHours && <p className="text-muted">Pick how often you will look at her. HorseGPT shows when the next look is due. It does not send alarms.</p>}
          <ActionForm action={nightSettingsAction} submit="Save night checks" hidden={{ breeding: b.id }} resetOnSave={false} variant="secondary">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Check her every" htmlFor={`ev-${id}`}><Select id={`ev-${id}`} name="every" defaultValue={String(w.everyHours ?? 2)}>
                {CHECK_HOURS.map((h) => <option key={h} value={h}>{h === 1 ? "1 hour" : `${h} hours`}</option>)}</Select></Field>
              <Field label="Barn camera link (optional)" htmlFor={`cam-${id}`} hint="A link to your own camera page."><TextInput id={`cam-${id}`} name="camera_url" type="url" inputMode="url" maxLength={500} defaultValue={w.cameraUrl ?? ""} autoComplete="off" aria-describedby={`cam-${id}-hint`} /></Field>
            </div>
          </ActionForm>
          {w.cameraUrl && <p><a href={w.cameraUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center gap-2 font-semibold"><Icon name="camera" size={18} />Open the barn camera (new tab)</a></p>}
        </div>
      </Disclosure>

      <p><Link href={`/breeding/${b.id}`} className="inline-flex min-h-12 items-center gap-1 font-semibold">Open her timeline<Icon name="chevronRight" size={18} /></Link></p>
    </Card>
  );
}
