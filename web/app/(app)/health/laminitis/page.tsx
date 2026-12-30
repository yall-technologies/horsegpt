import type { Metadata } from "next";
import Link from "next/link";
import { CallVetProvider } from "@/components/health/call-vet";
import { FootChart, FootLogForm } from "@/components/health/foot-log";
import { GrazingHelper } from "@/components/health/grazing-helper";
import { LaminitisChecker } from "@/components/health/laminitis-checker";
import { Sheet } from "@/components/care/sheet";
import { Badge } from "@core/ui/badge";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { longDate, todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { listFootLogs, listLaminitisChecks } from "@/lib/data/health";
import { ENDO_GUIDE, FEET_CALM, LAMINITIS_NUMBER_SOURCES, LAMINITIS_SOURCES, LEVEL_WORDS, compareChecks, feetLeftOut, dayFeet, footFlags, obelFor, testReminder } from "@/lib/laminitis";
import { getTz } from "@core/config/tz";

import { need } from "@core/data/need";
import { HorseOptions } from "@/components/horses/horse-options";
export const metadata: Metadata = { title: "Laminitis and metabolic risk" };

const RELOAD = "It may be a weak signal. Reload the page to try again.";
const TONE = { none: "neutral", low: "neutral", watch: "warn", high: "warn", now: "danger" } as const;

export default async function LaminitisPage({ searchParams }: { searchParams: Promise<{ horse?: string }> }) {
  const sp = await searchParams;
  const tz = await getTz();
  const today = todayIn(tz);
  const herd = await listHorses(), horses = herd.rows;
  const horse = horses.find((h) => h.id === sp.horse) ?? horses[0] ?? null;
  const [checks, logs] = horse ? await Promise.all([listLaminitisChecks(horse.id), listFootLogs(horse.id)]) : [{ rows: [], state: "ok" as const }, { rows: [], state: "ok" as const }];
  const lastTest = checks.rows.map((c) => c.endocrineTestedOn).filter((d): d is string => !!d).sort().pop() ?? null;
  // Only a blood test date quiets this. A saved check never does: an empty one proves nothing, and any tick is a reason to ask.
  const reminder = horse && checks.state === "ok" ? testReminder(lastTest, today, true) : null;
  const logsNew = [...logs.rows].sort((a, b) => b.date.localeCompare(a.date));
  const feetNow = logsNew[0] && dayFeet(logs.rows, logsNew[0].date);
  const flags = logsNew[0] && feetNow ? footFlags(feetNow, dayFeet(logs.rows, addDay(logsNew[0].date, -1))) : [];
  const leftOut = feetNow ? feetLeftOut(feetNow) : [];
  return (
    <CallVetProvider feet={flags.some((f) => f.level === "call")} feetRead={!herd.failed && logs.state === "ok"}>
      <PageHeader title="Laminitis and metabolic risk" sub="Tick the signs you see and the risk factors that apply. The result says what to do next. It is not a diagnosis." />
      {horses.length > 1 && (
        <form method="get" className="mb-5 flex flex-wrap items-end gap-3" aria-label="Choose a horse">
          <div className="field"><label htmlFor="lam-pick">Horse</label><select id="lam-pick" name="horse" defaultValue={horse?.id} className="input min-h-12 appearance-auto"><HorseOptions horses={horses.map((h) => ({ id: h.id, name: callName(h) }))} /></select></div>
          <button type="submit" className="min-h-12 rounded-[12px] border-[1.5px] border-line bg-card px-5 font-semibold hover:bg-soft">Show this horse</button>
        </form>
      )}
      <LaminitisChecker horses={horses.map((h) => ({ id: h.id, name: callName(h) }))} horseId={horse?.id ?? null} today={today} />

      <section className="mt-10" aria-labelledby="lam-feet">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 id="lam-feet" className="flex-1 text-[22px]">Daily pulse and hoof heat{horse ? `: ${callName(horse)}` : ""}</h2>
          {horse && <Sheet label="Log today's feet" title={`Pulse and hoof heat for ${callName(horse)}`} variant="primary"><FootLogForm horseId={horse.id} today={today} /></Sheet>}
        </div>
        {herd.failed || logs.state !== "ok" ? <ErrorState title="Your saved foot checks didn't load." body={RELOAD} />
          : !horse ? <p className="text-muted">Add a horse on <Link href="/care">your horse&apos;s health page</Link> to keep a daily log.</p>
          : logs.rows.length === 0 ? <p className="text-muted">No foot checks saved yet. Check each foot&apos;s pulse and heat at the same time every day while the grass is rich or your horse is at risk, and a chart builds here.</p>
          : (
            <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
              <FootChart logs={logs.rows} />
              <div className="grid gap-2">
                {flags.length > 0 && <div role="status" className="rounded-[16px] border border-[#E7B8B1] bg-error-soft p-4"><h3 className="mb-1 text-[18px]">From the latest check ({longDate(need(logsNew[0], "logsNew[0]").date)})</h3><ul className="grid list-disc gap-1 pl-5">{flags.map((f) => <li key={f.text}>{f.text}</li>)}</ul></div>}
                {flags.length === 0 && <p className="rounded-[12px] border border-line bg-card p-3">Latest check ({longDate(need(logsNew[0], "logsNew[0]").date)}): <span>{FEET_CALM}</span></p>}
                {leftOut.length > 0 && <p className="rounded-[12px] border border-line bg-card p-3"><span className="font-semibold">Not fully checked:</span> {leftOut.map((f, i) => <span key={f}>{i > 0 && ", "}<span>{f}</span></span>)}</p>}
              </div>
            </div>
          )}
      </section>

      <section className="mt-10" aria-labelledby="lam-graze">
        <h2 id="lam-graze" className="mb-2 text-[22px]">Is it safe to graze now?</h2>
        <GrazingHelper month={Number(today.slice(5, 7))} />
      </section>

      <section className="mt-10 max-w-3xl" aria-labelledby="lam-endo">
        <h2 id="lam-endo" className="mb-2 text-[22px]">Testing for EMS and Cushing&apos;s disease (PPID)</h2>
        <p className="mb-3">{ENDO_GUIDE.intro}</p>
        {reminder && <p role="status" className={`mb-3 rounded-[12px] border p-3 font-semibold ${reminder.due ? "border-gold-line bg-gold-soft" : "border-line bg-card"}`}>{callName(horse!)}: {reminder.words}</p>}
        <h3 className="mb-1 text-[18px]">Cushing&apos;s (PPID)</h3>
        <ul className="mb-3 grid list-disc gap-1 pl-5">{ENDO_GUIDE.ppid.map((x) => <li key={x}>{x}</li>)}</ul>
        <h3 className="mb-1 text-[18px]">Equine metabolic syndrome (EMS)</h3>
        <ul className="mb-3 grid list-disc gap-1 pl-5">{ENDO_GUIDE.ems.map((x) => <li key={x}>{x}</li>)}</ul>
        <p className="text-[14.5px] text-muted">{ENDO_GUIDE.note}</p>
      </section>

      <section className="mt-10" aria-labelledby="lam-hist">
        <h2 id="lam-hist" className="mb-2 text-[22px]">Saved checks{horse ? `: ${callName(horse)}` : ""}</h2>
        {herd.failed || checks.state !== "ok" ? <ErrorState title="Your saved checks didn't load." body={RELOAD} /> : checks.rows.length === 0 ? <p className="text-muted">No checks saved yet. Save one above and it shows here, so you can compare over time.</p> : (
          <ul className="grid gap-2">
            {checks.rows.slice(0, 12).map((c, i, all) => {
              const prev = all[i + 1];
              const diff = prev ? compareChecks(prev, c) : [];
              return (
                <li key={c.id} className="rounded-[12px] border border-line bg-card p-3">
                  <div className="flex flex-wrap items-center gap-2"><span className="num font-semibold">{longDate(c.date)}</span><Badge tone={TONE[c.level]}>{LEVEL_WORDS[c.level]}</Badge>
                    <span className="text-muted">{c.signs.length} sign{c.signs.length === 1 ? "" : "s"}, {c.risks.length} risk factor{c.risks.length === 1 ? "" : "s"}{c.obel ? `, Obel grade ${c.obel} (${obelFor(c.obel)?.title})` : ""}</span></div>
                  {c.note && <p className="long-text">{c.note}</p>}
                  {diff.length > 0 && <ul className="mt-1 grid list-disc gap-0.5 pl-5 text-[15px]" aria-label="Changes since the check before">{diff.map((d) => <li key={d}>{d}</li>)}</ul>}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="mt-8" aria-labelledby="lam-sources">
        <h2 id="lam-sources" className="mb-2 text-[18px]">Read more and where the numbers come from</h2>
        <ul className="grid list-disc gap-1 pl-5">
          {LAMINITIS_SOURCES.map((s) => <li key={s.href}><a href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a></li>)}
        </ul>
        <details className="mt-3"><summary className="min-h-12 cursor-pointer py-3 font-semibold">What each rule is based on</summary>
          <ul className="grid gap-2 pl-1">{LAMINITIS_NUMBER_SOURCES.map((s) => <li key={s.supports} className="text-[15px]">{s.supports}. <a href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a> <span className="text-muted">({s.status})</span></li>)}</ul>
        </details>
      </section>
    </CallVetProvider>
  );
}

function addDay(ymd: string, n: number) { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
