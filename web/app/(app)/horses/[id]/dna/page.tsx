import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DnaTests, RecordHint } from "@features/my-horses";
import { dnaRules, loadDna, loadRecordHits, loadTag } from "@features/my-horses/server";
import { BackLink } from "@/components/entities/bits";
import { fmtDay, todayIn } from "@/lib/care-dates";
import { getHorse, getHorseAccess } from "@/lib/data/horses";
import { myDeadlines } from "@/lib/data/programs";
import { getTz } from "@core/config/tz";
import { PageHeader } from "@core/ui";

export const metadata: Metadata = { title: "DNA, records and deadlines" };
const YEAR = "2000".length;
const DOLLAR = 100;

export default async function DnaPage({ params }: { params: Promise<{ id: string }> }) {
  const ref = decodeURIComponent((await params).id);
  const [access, { horse }, rules] = await Promise.all([getHorseAccess(ref), getHorse(ref), dnaRules()]);
  const id = access.animalId;
  if (!id || !horse) notFound();
  const today = todayIn(await getTz());
  const [tests, { canManage }, deadlines] = await Promise.all([loadDna(id), loadTag(id), access.canEdit ? myDeadlines(rules.deadlineDays) : null]);
  const record = canManage ? await loadRecordHits(id, horse, rules.least) : null;
  const page = `/horses/${encodeURIComponent(ref)}`;
  const age = horse.foaled ? Number(today.slice(0, YEAR)) - Number(horse.foaled.slice(0, YEAR)) : null;
  const mine = deadlines?.ok ? deadlines.data.filter((d) => d.animal_id === id) : [];
  return (
    <div className="mx-auto grid w-full max-w-[820px] gap-8">
      <div className="grid gap-5"><BackLink href={page}>Back to the horse</BackLink><PageHeader title="DNA, records and deadlines" sub={`For ${horse.callName || horse.name}.`} /></div>
      {record && <section aria-labelledby="record" className="grid gap-3"><h2 id="record">Registry record</h2>
        {record.problem && <p role="alert" className="error-box">{record.problem}</p>}
        {(!record.problem || record.hits.length > 0) && <RecordHint animalId={id} name={horse.name} tied={record.tied} hits={record.hits} />}</section>}
      <section aria-labelledby="dna" className="grid gap-3"><h2 id="dna">DNA tests</h2>
        {access.canEdit && <p>Order the test from the lab itself, then keep track of it here. Put the lab&rsquo;s report under <Link href={`${page}?tab=files`}>Files</Link>.</p>}
        {canManage && <p><Link href={`${page}/papers`} className="inline-flex min-h-12 items-center underline">Make HorseGPT papers for this horse</Link></p>}
        {tests.state === "error" ? <p role="alert" className="error-box">DNA tests didn&rsquo;t load. Reload the page to try again.</p>
          : <DnaTests animalId={id} tests={tests.rows} canEdit={access.canEdit} lists={rules} today={today} shownFirst={rules.shownFirst} />}</section>
      {access.canEdit && (
        <section aria-labelledby="deadlines" className="grid gap-3"><h2 id="deadlines">Programs and futurities</h2>
          <p>{age !== null && age >= 0 ? `By show rules every horse turns a year older on January 1, so this is its ${age}-year-old season.` : "Add the foaling year and this horse's show age shows here."}</p>
          {deadlines && !deadlines.ok ? <p role="alert" className="error-box">{deadlines.error}</p> : mine.length === 0 ? <p className="text-muted">No unpaid program deadlines in the next {rules.deadlineDays} days.</p> : (
            <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">{mine.map((d) => <li key={`${d.program}${d.deadline}`} className="px-4 py-3"><span className="font-semibold tabular-nums">{fmtDay(d.due_on)}</span> {d.program}: {d.deadline}{d.fee_cents !== null && `, $${(d.fee_cents / DOLLAR).toLocaleString("en-US")}`}</li>)}</ul>)}
          <p className="flex flex-wrap gap-x-5"><Link href="/programs" className="inline-flex min-h-12 items-center underline">Find a program and nominate</Link><Link href="/incentives/check" className="inline-flex min-h-12 items-center underline">Check what this horse is eligible for</Link></p></section>
      )}
    </div>
  );
}
