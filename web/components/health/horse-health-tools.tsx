import Link from "next/link";
import { VitalsCharts } from "@/components/health/vitals-charts";
import { ReadingList, VitalsSheet } from "@/components/health/vitals-panel";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { dayShort, longDate, todayIn } from "@/lib/care-dates";
import { callName, type Horse } from "@/lib/data/care";
import { listReadings } from "@/lib/data/health";
import { getUnits } from "@/lib/data/riding";
import { HorsePlans, healthLists } from "@features/horse-health/server";
import { getTz } from "@core/config/tz";
import { AGE_GROUPS, VITALS, VITAL_KEYS, VITAL_SOURCES, ageGroupFor, baselineFlags, checkVital, examFlags, series, trendAlerts } from "@/lib/vitals";
import { vetNowLately } from "@/lib/vet-now";

const TONE = { normal: "ok", low: "warn", high: "warn", urgent: "danger", none: "neutral" } as const;
const WORD = { normal: "Usual range", low: "A little low", high: "A little high", urgent: "Call your vet", none: "" } as const;

// Under a horse's care page: vitals and weight over time, medication plans with doses to tick off, and the report links.
export async function HorseHealthTools({ horse }: { horse: Horse }) {
  const tz = await getTz();
  const today = todayIn(tz);
  const name = callName(horse);
  const [read, units, { vitals: ranges }] = await Promise.all([listReadings(horse.id), getUnits(), healthLists()]);
  const age = ageGroupFor(horse.foalYear, Number(today.slice(0, 4)), read.rows[0]?.ageGroup && read.rows[0].ageGroup === "newborn" ? "newborn" : undefined);
  const vetNow = vetNowLately(read.rows, age, today, ranges);
  const examined = read.rows.find((r) => r.exam && r.date === read.rows[0]?.date); // rows come newest first
  const trends = trendAlerts(read.rows);
  const personal = baselineFlags(read.rows);
  const ageLabel = AGE_GROUPS.find((a) => a.key === age)?.label ?? "Adult";

  return (
    <div className="mt-10 grid gap-10">
      <section id="vitals" aria-labelledby="h-vitals" className="min-w-0 scroll-mt-4">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 id="h-vitals" className="flex-1">Vitals and weight</h2>
          <VitalsSheet label="Log vitals or weight" title={`Log vitals or weight for ${name}`}
            form={{ horseId: horse.id, today, temp: units.temp, weight: units.weight, age, ranges }} />
        </div>
        {read.state === "missing" ? <NotSwitchedOn what="Vitals and weight" />
          : read.state === "error" ? <ErrorState title="Vitals didn't load." body="It may be a weak signal. Reload the page to try again." />
          : read.rows.length === 0 ? (
            <EmptyState icon="gauge" title={`No vitals or weights for ${name} yet`}
              body={<>Log a temperature, pulse, breathing rate, weight or body score and a chart builds here. Not sure how? See the <Link href="/health/first-aid/when-to-call-the-vet">first aid guide</Link>.</>} />
          ) : (
            <div className="grid gap-5">
              {vetNow && vetNow.level !== "ok" && (
                <section aria-labelledby="h-vetnow" role="status" className={`rounded-[16px] border p-4 ${vetNow.level === "watch" ? "border-gold-line bg-gold-soft" : "border-[#E7B8B1] bg-error-soft"}`}>
                  <h3 id="h-vetnow" className="mb-1 text-[19px]">{vetNow.title}</h3>
                  {vetNow.days.map((d) => (
                    <div key={d.date} className="mb-1">
                      {d.newest ? <p className="mb-1 text-[14.5px] text-muted">From the newest reading ({dayShort(d.date)}).</p> : <p className="mb-1 text-[14.5px] text-muted">{`From what was saved on ${longDate(d.date)}.`}</p>}
                      <ul className="grid list-disc gap-1 pl-5">{d.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
                    </div>
                  ))}
                  {vetNow.better && <p className="mt-2 font-semibold">A later check that day was better. Call your vet anyway: it can turn bad again.</p>}
                  <p className="mt-2"><Link href="/health/first-aid/when-to-call-the-vet">What to tell the vet</Link></p>
                </section>
              )}
              {(trends.length > 0 || personal.length > 0) && (
                <section aria-labelledby="h-trends" className="rounded-[16px] border border-gold-line bg-gold-soft p-4">
                  <h3 id="h-trends" className="mb-1 text-[19px]">Changes to watch</h3>
                  <ul className="grid list-disc gap-1 pl-5">
                    {trends.map((t) => <li key={t.kind}>{t.words}</li>)}
                    {personal.map((p) => <li key={p.key}>{VITALS[p.key].label} {p.value}: {p.check.words}</li>)}
                  </ul>
                </section>
              )}
              <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5" aria-label="Latest readings">
                {VITAL_KEYS.flatMap((k) => {
                  const pts = series(read.rows, k);
                  const last = pts[pts.length - 1];
                  if (!last) return [];
                  const c = checkVital(k, last.value, age, ranges);
                  return [(
                    <li key={k} className="rounded-[16px] border border-line bg-card p-3">
                      <p className="text-[14.5px] text-muted">{VITALS[k].label}</p>
                      <p className="num text-[22px] font-semibold">{last.value} <span className="text-[14.5px] font-normal text-muted">{VITALS[k].unit}</span></p>
                      {c.status !== "none" && <Badge tone={TONE[c.status]}>{WORD[c.status]}</Badge>}
                    </li>
                  )];
                })}
              </ul>
              {examined?.exam && examFlags(examined.exam).length > 0 && (
                <section aria-labelledby="h-exam" className="rounded-[16px] border border-line bg-card p-4">
                  <h3 id="h-exam" className="mb-1 text-[18px]">From the full exam on {dayShort(examined.date)}</h3>
                  <ul className="grid list-disc gap-1 pl-5">{examFlags(examined.exam).map((f) => <li key={f.text}>{f.text}</li>)}</ul>
                </section>
              )}
              <VitalsCharts readings={read.rows} today={today} age={age} name={name} ranges={ranges} />
              <div>
                <h3 className="mb-2 text-[18px]">Readings</h3>
                <ReadingList readings={read.rows} horseId={horse.id} />
              </div>
              <p className="text-[14.5px] text-muted">
                Usual ranges shown are for a resting {ageLabel.toLowerCase()}. They are a guide, not a diagnosis. Your horse&apos;s own usual numbers matter most. Read more:{" "}
                {VITAL_SOURCES.map((s, i) => <span key={s.href}>{i > 0 && ", "}<a href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a></span>)}.
              </p>
            </div>
          )}
      </section>

      <HorsePlans horse={{ id: horse.id, name }} />

      <section aria-labelledby="h-report" className="min-w-0">
        <h2 id="h-report" className="mb-2">Reports</h2>
        <p className="mb-3 text-muted">Everything on {name}&apos;s record, as a page to print or save as PDF, or as a spreadsheet file.</p>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href={`/care/${horse.id}/report`} icon="file">Printable report</ButtonLink>
          <ButtonLink href={`/care/${horse.id}/report/csv`} prefetch={false} icon="doc">Download CSV</ButtonLink>
        </div>
      </section>
    </div>
  );
}
