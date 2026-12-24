import { cache } from "react";
import { pageTitle } from "@core/data/page-title";
import Link from "next/link";
import { findPrograms, programItems, type ProgramItem } from "@/lib/data/results-read";
import { myHorses, myNominations } from "@/lib/data/programs";
import { today, upcomingFees } from "@/lib/data/program-deadlines";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Field, Select, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { ResultsTabs } from "@/components/results/results-tabs";
import { DeadlineList, NominationList } from "@/components/results/nominations";
import { day, param } from "@/components/results/format";
import { pickId } from "@features/chat-ai";
import { nominateAction } from "../actions";

const readPrograms = cache(findPrograms);
export const generateMetadata = pageTitle<{ slug: string }>("Program", async (params) => {
  const slug = param(params.slug);
  const found = await readPrograms(slug);
  return found.ok ? found.data.find((p) => p.slug === slug)?.name : null;
});

const iso = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);

// One program: fees with due dates, events, and a form to nominate one of your horses.
export default async function ProgramPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ horse?: string }> }) {
  const slug = param((await params).slug);
  const { horse: horseParam } = await searchParams;
  const back = <p><Link href="/programs" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Incentives</Link></p>;
  const [found, items, horses, noms] = await Promise.all([readPrograms(slug), programItems(slug), myHorses(), myNominations()]);
  if (!found.ok || !items.ok) {
    const e = !found.ok ? found : !items.ok ? items : null;
    return <div className="mx-auto grid max-w-[1000px] gap-4">{back}<ErrorState title={e?.offline ? "Programs aren't connected yet" : "This program didn't load"} body={e?.error} /></div>;
  }
  const prog = found.data.find((p) => p.slug === slug);
  if (!prog) return <div className="mx-auto grid max-w-[1000px] gap-4">{back}<EmptyState icon="ribbon" title="No program here" body="It may have been renamed." action={{ label: "All programs", href: "/programs" }} /></div>;

  const preHorse = horses.ok ? pickId(horseParam, horses.data.map((h) => h.id)) : null;
  const fees = items.data.filter((i) => i.kind === "fee");
  const events = items.data.filter((i) => i.kind === "event");
  const years = [...new Set([...(prog.years ?? []), String(new Date().getFullYear() + 1), String(new Date().getFullYear())])].filter((y) => /^\d{4}$/.test(y)).sort().reverse();
  const mine = noms.ok ? noms.data.filter((n) => n.program.toLowerCase() === prog.name.toLowerCase()) : [];
  const upcoming = mine.flatMap((n) => upcomingFees(items.data, n, null)).sort((a, b) => a.due.localeCompare(b.due));
  const source = items.data.find((i) => i.source_url)?.source_url;

  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      {back}
      <PageHeader title={prog.name}
        sub={<>{[prog.years?.length ? `Years ${prog.years.slice(0, 4).join(", ")}` : null, "Fees, due dates and events as the program publishes them"].filter(Boolean).join(" · ")}
          {source && <> · <a href={source} target="_blank" rel="noopener noreferrer" className="underline">Program website<span className="sr-only"> (opens a new tab)</span></a></>}</>} />
      <ResultsTabs current="programs" />

      <section id="nominate" aria-labelledby="nom-h" className="grid scroll-mt-20 gap-3">
        <h2 id="nom-h">Nominate a horse</h2>
        <Card className="grid gap-3">
          {!horses.ok ? <ErrorState title="Your horses can't be read right now" body={horses.error} />
            : !horses.data.length ? <EmptyState icon="horse" title="Add a horse first" body="Nominations are saved to one of your horses." action={{ label: "Add a horse", href: "/horses" }} />
            : (
              <>
                <p className="text-[15.5px]">Keep track of your nomination here. Pay and enter with {prog.name} directly; HorseGPT doesn&apos;t take nomination payments.</p>
                <ActionForm action={nominateAction} hidden={{ program: prog.name, slug }} submit="Save nomination">
                  <div className="grid gap-3 md:grid-cols-2">
                    <Field label="Horse" htmlFor="nm-horse">
                      <Select id="nm-horse" name="horse" required defaultValue={preHorse ?? ""}>
                        <option value="" disabled>Pick a horse</option>
                        {horses.data.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                      </Select>
                    </Field>
                    <Field label="Year" htmlFor="nm-year">
                      <Select id="nm-year" name="year" defaultValue={years[0]}>
                        {years.map((y) => <option key={y} value={y}>{y}</option>)}
                      </Select>
                    </Field>
                    <Field label="Nomination number (optional)" htmlFor="nm-no">
                      <TextInput id="nm-no" name="number" maxLength={60} autoComplete="off" />
                    </Field>
                    <Field label="Fee" htmlFor="nm-paid">
                      <Select id="nm-paid" name="paid" defaultValue="unpaid">
                        <option value="unpaid">Not paid yet (remind me of due dates)</option>
                        <option value="paid">Already paid</option>
                      </Select>
                    </Field>
                  </div>
                </ActionForm>
              </>
            )}
        </Card>
        {mine.length > 0 && (
          <>
            <h3 className="text-[18px]">Your nominations to {prog.name}</h3>
            <NominationList rows={mine} />
            {upcoming.length > 0 && <><h3 className="text-[18px]">Coming up for your horses</h3><DeadlineList rows={upcoming} /></>}
          </>
        )}
      </section>

      <section aria-labelledby="fee-h" className="grid gap-3">
        <h2 id="fee-h">Fees and deadlines</h2>
        {!fees.length ? <p className="rounded-[12px] border border-line bg-card px-4 py-3 text-[15.5px]">No fees published for this program yet.</p> : <ItemList rows={fees} />}
      </section>

      <section aria-labelledby="ev-h" className="grid gap-3">
        <h2 id="ev-h">Events</h2>
        {!events.length ? <p className="rounded-[12px] border border-line bg-card px-4 py-3 text-[15.5px]">No events published for this program yet.</p> : <ItemList rows={events} />}
      </section>
    </div>
  );
}

function ItemList({ rows }: { rows: ProgramItem[] }) {
  const now = today();
  return (
    <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
      {rows.map((i, n) => {
        const d = iso(i.due);
        return (
          <li key={n} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-4 py-3 md:px-5">
            <div className="min-w-0 flex-1">
              <p className="font-semibold long-text">{i.label ?? (i.kind === "fee" ? "Fee" : "Event")}{i.year ? <span className="font-normal text-muted"> · {i.year}</span> : null}</p>
              <p className="text-[14.5px] text-muted">
                {i.kind === "fee" ? (d ? `Due ${day(d)}` : i.due ? `Due ${i.due}` : "Due date not published") : (d ? day(d) : i.due ?? "Dates not published")}
                {i.detail ? ` · ${i.detail}` : ""}
              </p>
              {i.source_url && <p className="text-[14px]"><a href={i.source_url} target="_blank" rel="noopener noreferrer" className="underline">Source<span className="sr-only"> (opens a new tab)</span></a></p>}
            </div>
            <div className="flex flex-col items-end gap-1">
              {i.amount && <p className="font-bold num">{i.amount}</p>}
              {d && <Badge tone={d < now ? "neutral" : "teal"}>{d < now ? "Passed" : "Upcoming"}</Badge>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
