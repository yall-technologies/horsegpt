import Link from "next/link";
import { VitalsCharts } from "@/components/health/vitals-charts";
import { PlanForm, Plans, type PlanView } from "@/components/health/meds-panel";
import { ReadingList, VitalsForm } from "@/components/health/vitals-panel";
import { Sheet } from "@/components/care/sheet";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { dayShort, timeIn, todayIn, ymdIn } from "@/lib/care-dates";
import { callName, type Horse } from "@/lib/data/care";
import { listDoses, listPlans, listReadings } from "@/lib/data/health";
import { getUnits } from "@/lib/data/riding";
import { getTz } from "@/lib/tz";
import { AGE_GROUPS, VITALS, VITAL_KEYS, VITAL_SOURCES, ageGroupFor, baselineFlags, callVetNow, checkVital, examFlags, series, trendAlerts } from "@/lib/vitals";

const TONE = { normal: "ok", low: "warn", high: "warn", urgent: "danger", none: "neutral" } as const;
const WORD = { normal: "Usual range", low: "A little low", high: "A little high", urgent: "Call your vet", none: "" } as const;
const ROUTE: Record<string, string> = { oral: "by mouth", im: "shot in the muscle", iv: "into the vein", sq: "under the skin", topical: "on the skin", joint: "into a joint", eye: "in the eye", other: "" };

// Under a horse's care page: vitals and weight over time, medication plans with doses to tick off, and the report links.
export async function HorseHealthTools({ horse }: { horse: Horse }) {
  const tz = await getTz();
  const today = todayIn(tz);
  const name = callName(horse);
  const [read, plansRes, units] = await Promise.all([listReadings(horse.id), listPlans(horse.id), getUnits()]);
  const { doses, failed: dosesFailed } = await listDoses(plansRes.rows);
  const age = ageGroupFor(horse.foalYear, Number(today.slice(0, 4)), read.rows[0]?.ageGroup && read.rows[0].ageGroup === "newborn" ? "newborn" : undefined);
  const newest = read.rows.length ? [...read.rows].sort((a, b) => b.date.localeCompare(a.date))[0] : null;
  const vetNow = newest ? callVetNow({ age: newest.ageGroup ?? age, temp: newest.temp, pulse: newest.pulse, resp: newest.resp, exam: newest.exam }) : null;
  const trends = trendAlerts(read.rows);
  const personal = baselineFlags(read.rows);
  const ageLabel = AGE_GROUPS.find((a) => a.key === age)?.label ?? "Adult";
  const plans: PlanView[] = plansRes.rows.map((p) => {
    const ds = (doses.get(p.id) ?? []).map((d) => ({ originalAt: d.originalAt, label: `${dayShort(ymdIn(d.occursAt, tz))}, ${timeIn(d.occursAt, tz)}`, status: d.status, no: d.no }));
    const how = [p.dose != null ? `${p.dose}${p.doseUnit ? ` ${p.doseUnit}` : ""}` : null, p.route ? ROUTE[p.route] : null,
      p.everyHours % 24 === 0 ? (p.everyHours === 24 ? "once a day" : `every ${p.everyHours / 24} days`) : `every ${p.everyHours} hours`].filter(Boolean).join(", ");
    return { id: p.id, drug: p.drug, how, eventId: p.eventId, doses: ds, total: p.doseCount ?? ds.length, given: ds.filter((d) => d.status === "done").length, notes: p.notes };
  });

  return (
    <div className="mt-10 grid gap-10">
      <section id="vitals" aria-labelledby="h-vitals" className="min-w-0 scroll-mt-4">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 id="h-vitals" className="flex-1">Vitals and weight</h2>
          <Sheet label="Log vitals or weight" title={`Log vitals or weight for ${name}`} variant="primary">
            <VitalsForm horseId={horse.id} today={today} temp={units.temp} weight={units.weight} age={age} />
          </Sheet>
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
                  <p className="mb-1 text-[14.5px] text-muted">From the newest reading ({newest ? dayShort(newest.date) : ""}).</p>
                  <ul className="grid list-disc gap-1 pl-5">{vetNow.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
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
                  const c = checkVital(k, last.value, age);
                  return [(
                    <li key={k} className="rounded-[16px] border border-line bg-card p-3">
                      <p className="text-[14.5px] text-muted">{VITALS[k].label}</p>
                      <p className="num text-[22px] font-semibold">{last.value} <span className="text-[14.5px] font-normal text-muted">{VITALS[k].unit}</span></p>
                      {c.status !== "none" && <Badge tone={TONE[c.status]}>{WORD[c.status]}</Badge>}
                    </li>
                  )];
                })}
              </ul>
              {newest?.exam && examFlags(newest.exam).length > 0 && (
                <section aria-labelledby="h-exam" className="rounded-[16px] border border-line bg-card p-4">
                  <h3 id="h-exam" className="mb-1 text-[18px]">From the full exam on {dayShort(newest.date)}</h3>
                  <ul className="grid list-disc gap-1 pl-5">{examFlags(newest.exam).map((f) => <li key={f.text}>{f.text}</li>)}</ul>
                </section>
              )}
              <VitalsCharts readings={read.rows} today={today} age={age} name={name} />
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

      <section id="medications" aria-labelledby="h-meds" className="min-w-0 scroll-mt-4">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 id="h-meds" className="flex-1">Medicine plans</h2>
          <Sheet label="Start a medicine plan" title={`Start a medicine plan for ${name}`} variant="primary">
            <PlanForm horseId={horse.id} today={today} />
          </Sheet>
        </div>
        {plansRes.state === "missing" ? <NotSwitchedOn what="Medicine plans" />
          : plansRes.state === "error" ? <ErrorState title="Medicine plans didn't load." body="It may be a weak signal. Reload the page to try again." />
          : plans.length === 0 ? (
            <EmptyState icon="bell" title={`No medicine plans for ${name}`} body="Start a plan with the medicine, how many doses and how far apart. Each dose goes on the calendar and shows here to tick off." />
          ) : (
            <>
              {dosesFailed && <p role="alert" className="mb-3 rounded-[12px] border border-[#E7B8B1] bg-error-soft p-3">Some doses didn&apos;t load. Reload the page to try again.</p>}
              <Plans plans={plans} horseId={horse.id} />
            </>
          )}
      </section>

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
