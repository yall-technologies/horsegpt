import type { Metadata } from "next";
import Link from "next/link";
import { Sheet } from "@/components/care/sheet";
import { TzCookie } from "@/components/care/tz-cookie";
import { LogShotForm } from "@/components/health/shots-form";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { longDate, todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { listShotRecords } from "@/lib/data/shots";
import { SHEDDER_WORDS, SOURCES as PARASITE_SOURCES } from "@/lib/parasite";
import { shotsFor } from "@/lib/shots-view";
import { COGGINS_STATE_NOTE, CORE, SOURCES as VACCINE_SOURCES } from "@/lib/vaccines";
import { getTz } from "@core/config/tz";
import { cogginsAnswer, COGGINS_WHY, type CogginsAnswer } from "@features/uploads-documents";

import { need } from "@core/data/need";
export const metadata: Metadata = { title: "Vaccines, deworming and Coggins" };

const TONE = { never: "neutral", overdue: "danger", soon: "warn", ok: "ok" } as const;
const WORD = { never: "Not on file", overdue: "Overdue", soon: "Due soon", ok: "Up to date" } as const;

/** A positive never counts. One with no negative result doesn't either; once it has run out, the page says that instead. */
const notGood = (c: { result: unknown; status: { state: string } }) => {
  const answer = cogginsAnswer(c.result);
  return answer === "positive" || (answer === "none" && c.status.state !== "expired");
};
/** A Coggins that isn't plainly negative: what it says and what to do, never a "good until" date. */
function CogginsNotGood({ on, answer }: { on: string; answer: CogginsAnswer }) {
  if (answer === "negative") return null;
  return (
    <div className="grid gap-1 text-[16px]">
      <p className="flex flex-wrap items-center gap-2">Tested {longDate(on)} <Badge tone={answer === "positive" ? "danger" : "warn"}>{answer === "positive" ? "Positive" : "No negative result"}</Badge></p>
      <p className="long-text">{COGGINS_WHY[answer]}</p>
    </div>
  );
}

// AAEP core and risk-based vaccines per horse, Coggins expiry, and deworming by fecal egg count.
export default async function ShotsPage() {
  const tz = await getTz();
  const today = todayIn(tz);
  const [horses, recs] = await Promise.all([listHorses(), listShotRecords()]);
  const thisYear = Number(today.slice(0, 4));
  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title="Vaccines, deworming and Coggins" sub={<>What each horse has had and what is due next. Your vet decides what your horse needs. <Link href="/health/medicine">Medicine plans</Link> are on their own page.</>}
        action={horses.rows.length > 0 ? <Sheet label="Log a shot, count or test" title="Log a shot, count or test" variant="primary"><LogShotForm horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} today={today} /></Sheet> : undefined} />
      <div className="grid max-w-4xl gap-6">
        {recs.state === "missing" ? <NotSwitchedOn what="Vaccine records" />
          : recs.state === "error" ? <ErrorState title="Records didn't load." body="It may be a weak signal. Reload the page to try again." />
          : horses.rows.length === 0 ? <EmptyState icon="horse" title="Add a horse first" body="Vaccine and deworming records belong to a horse." />
          : horses.rows.map((h) => {
            const age = h.foalYear ? thisYear - h.foalYear : null;
            const s = shotsFor(h.id, recs.rows, today, { ageYears: age });
            const shown = s.vaccines.filter((v) => v.vaccine.core || v.lastOn);
            return (
              <section key={h.id} aria-labelledby={`h-${h.id}`} className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5">
                <h2 id={`h-${h.id}`}>{callName(h)}</h2>
                <div>
                  <h3 className="mb-2 text-[17px]">Vaccines</h3>
                  <ul className="grid gap-2">
                    {shown.map((v) => (
                      <li key={v.vaccine.key} className="flex flex-wrap items-center gap-2 rounded-[10px] border border-line px-3 py-2">
                        <span className="min-w-0 flex-1 text-[16px] long-text"><span className="font-semibold">{v.vaccine.name}</span>{v.vaccine.core ? "" : " (risk-based)"}
                          <span className="block text-[15px] text-muted">{v.lastOn ? `Last ${longDate(v.lastOn)}${v.dueOn ? `, next ${longDate(v.dueOn)}` : ""}` : v.vaccine.series}</span></span>
                        <Badge tone={TONE[v.state]}>{WORD[v.state]}</Badge>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[15px] text-muted">Core vaccines (every horse): {CORE.map((c) => c.name).join(", ")}. Boosters shown are yearly; the AAEP says to consider every 6 months for horses under 5 or where mosquito season is long.</p>
                </div>
                <div className="grid gap-2">
                  <h3 className="text-[17px]">Coggins test</h3>
                  {s.coggins && notGood(s.coggins) ? <CogginsNotGood on={s.coggins.testedOn} answer={cogginsAnswer(s.coggins.result)} /> : s.coggins ? (
                    <p className="flex flex-wrap items-center gap-2 text-[16px]">Tested {longDate(s.coggins.testedOn)}, good until {longDate(s.coggins.status.expiresOn)}
                      <Badge tone={s.coggins.status.state === "expired" ? "danger" : s.coggins.status.state === "soon" ? "warn" : "ok"}>
                        {s.coggins.status.state === "expired" ? `Expired ${-s.coggins.status.days} days ago` : `${s.coggins.status.days} days left`}</Badge></p>
                  ) : <p className="text-muted">No Coggins test on file.</p>}
                  <p><Link href={`/health/coggins?horse=${h.id}`} className="font-semibold text-teal-dark underline underline-offset-4">Scan a Coggins</Link></p>
                </div>
                <div className="grid gap-2">
                  <h3 className="text-[17px]">Deworming</h3>
                  <p className="text-[16px] long-text">
                    {s.fec ? <>Last egg count {longDate(s.fec.on)}: <span className="font-semibold">{s.fec.epg != null ? `${s.fec.epg} eggs per gram` : "no number saved"}</span>{s.plan.shedder && <> <Badge tone={s.plan.shedder === "high" ? "danger" : s.plan.shedder === "moderate" ? "warn" : "ok"}>{SHEDDER_WORDS[s.plan.shedder]}</Badge></>}</> : "No fecal egg count on file."}
                    {s.lastDewormOn && <> Last dewormed {longDate(s.lastDewormOn)}.</>}
                  </p>
                  <p className="text-[16px] long-text">{s.plan.words}</p>
                  {(s.plan.nextDewormOn || s.plan.nextFecOn) && (
                    <p className="text-[16px]">{s.plan.nextDewormOn && <>Next deworming about <span className="font-semibold">{longDate(s.plan.nextDewormOn)}</span>. </>}{s.plan.nextFecOn && <>Next egg count about <span className="font-semibold">{longDate(s.plan.nextFecOn)}</span>.</>}</p>
                  )}
                </div>
              </section>
            );
          })}
        <section className="grid gap-2 text-[15.5px] text-muted long-text" aria-label="How these dates are worked out">
          <p>Egg counts: under 200 eggs per gram is a low shedder, 200 to 500 moderate, over 500 high. The AAEP names only the over-500 line; the 200 line is from University of Florida Extension. After a deworming, test again 14 days later: eggs should drop by more than 95%.</p>
          <p>{COGGINS_STATE_NOTE}</p>
          <p>Sources: {[...VACCINE_SOURCES, ...PARASITE_SOURCES].map((s, i) => <span key={s.id}>{i > 0 && "; "}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a></span>)} ({need(VACCINE_SOURCES[0], "VACCINE_SOURCES[0]").checked}).</p>
        </section>
      </div>
    </>
  );
}
