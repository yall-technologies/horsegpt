import Link from "next/link";
import { Field, Select, TextInput } from "@/components/care/fields";
import { isYmd, todayIn } from "@/lib/care-dates";
import { callName, listCurrentHorses } from "@/lib/data/care";
import { US_STATES, isState } from "@/lib/travel/states";
import { getTz } from "@core/config/tz";
import { Button, ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { healthLists } from "../data/lists";
import { healthNumbers } from "../data/numbers";
import { papersFor } from "../data/papers";
import { overall } from "../domain/papers";
import { KeepReady } from "./keep-ready";
import { PaperBadge, PaperLines } from "./paper-lines";
import { StateRules } from "./state-rules";
import { linesFor } from "./trip-papers";

/** Every horse's Coggins and certificate, checked against where you're going and when. */
export async function PapersPage({ from, to, on }: { from?: string; to?: string; on?: string }) {
  const [tz, horses, lists, numbers] = await Promise.all([getTz(), listCurrentHorses(), healthLists(), healthNumbers()]);
  const today = todayIn(tz), day = isYmd(on) && on >= today ? on : today;
  const trip = { on: day, from: isState(from) ? from : null, to: isState(to) ? [to] : [] };
  const papers = await papersFor(horses.rows.map((h) => h.id));
  return (
    <>
      <PageHeader title="Papers" sub="Coggins tests and health certificates, checked against where you're going." action={<ButtonLink href="/health/coggins" icon="camera" variant="primary">Scan a Coggins</ButtonLink>} />
      <form className="mb-6 grid max-w-4xl items-end gap-4 rounded-[16px] border border-line bg-card p-4 md:grid-cols-4" aria-label="Where you're going">
        <StatePick name="from" label="From" value={trip.from} /><StatePick name="to" label="To" value={trip.to[0] ?? null} />
        <Field label="Day you go" htmlFor="papers-on"><TextInput id="papers-on" name="on" type="date" min={today} defaultValue={day} /></Field>
        <Button type="submit" variant="primary">Check papers</Button>
      </form>
      {horses.failed || papers.failed ? <ErrorState title="The papers didn't load." body="Don't go by this page. Check your signal and reload it." />
        : !horses.rows.length ? <EmptyState icon="horse" title="Add a horse first" body="Papers belong to a horse." action={{ label: "Add a horse", href: "/horses/new" }} />
        : (
          <div className="grid max-w-4xl gap-6">
            <ul className="grid gap-4 md:grid-cols-2">
              {horses.rows.map((h) => {
                const lines = linesFor(papers.byHorse.get(h.id) ?? {}, trip, lists, numbers);
                return (
                  <li key={h.id} className="grid content-start gap-3 rounded-[16px] border border-line bg-card p-4">
                    <div className="flex flex-wrap items-center gap-2"><h2 className="min-w-0 flex-1 text-[19px] long-text">{callName(h)}</h2><PaperBadge state={overall(lines)} /></div>
                    <PaperLines lines={lines} />
                    <p className="flex flex-wrap gap-x-4"><Link href={`/health/papers/${h.id}`} className="inline-flex min-h-12 items-center font-semibold">Show at the gate</Link><Link href={`/health/coggins?horse=${h.id}`} className="inline-flex min-h-12 items-center">Scan a new one</Link></p>
                  </li>
                );
              })}
            </ul>
            <KeepReady pages={horses.rows.map((h) => `/health/papers/${h.id}`)} label="Keep them all on this phone" />
            {trip.to.length > 0 && !lists.failed && <StateRules states={trip.to} rules={lists.travelRules} today={today} staleDays={numbers.health_rule_stale_days} />}
          </div>
        )}
    </>
  );
}

function StatePick({ name, label, value }: { name: string; label: string; value: string | null }) {
  return <Field label={label} htmlFor={`papers-${name}`}><Select id={`papers-${name}`} name={name} defaultValue={value ?? ""}><option value="">Pick a state</option>{US_STATES.map(([code, state]) => <option key={code} value={code}>{state}</option>)}</Select></Field>;
}
