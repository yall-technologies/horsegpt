import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eventForOffice } from "@/lib/data/producer";
import { getTz } from "@core/config/tz";
import { safeTz } from "@/lib/care-dates";
import { STATUS_WORDS, eventDates } from "@/lib/producer-core";
import { PageHeader } from "@core/ui/page-header";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { OfficeExtras } from "@features/events-entries/server";
import { Tabs } from "@core/ui/tabs";
import { ArenaCard } from "./_sections/arena";
import { DetailsSection } from "./_sections/details";
import { ClassesSection } from "./_sections/classes";
import { EntriesSection } from "./_sections/entries";
import { DrawSection } from "./_sections/draw";
import { ScoringSection } from "./_sections/scoring";
import { MoneySection } from "./_sections/money";
import { StaffSection } from "./_sections/staff";
import { ReportSection } from "./_sections/report";
import { AwardsPanel, FlyerCard, NoticesTab, PrintCenter, SponsorsTab, ThanksPanel } from "@features/producer-office/server";

export const metadata: Metadata = { title: "Run your event" };

const TABS = [
  ["details", "Details"], ["classes", "Classes"], ["entries", "Entries"], ["draw", "Draw"], ["scoring", "Scoring"],
  ["money", "Money"], ["sponsors", "Sponsors"], ["notices", "Notices"], ["awards", "Awards"], ["print", "Print"],
  ["staff", "Staff and volunteers"], ["report", "Report"],
] as const;
type Tab = (typeof TABS)[number][0];

export default async function EventOfficePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; class?: string; note?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const a = await eventForOffice(id);
  if (a === "error") return <ErrorState title="This event can't be read right now" body="Nothing is lost. Try again in a minute." />;
  if (!a) notFound();
  const e = a.event;
  const tz = safeTz(e.timezone ?? (await getTz()));
  const gateOnly = !a.canRun;
  const tabs = gateOnly ? TABS.filter(([k]) => k === "entries") : TABS;
  const tab: Tab = (tabs.find(([k]) => k === sp.tab)?.[0] ?? (gateOnly ? "entries" : "details")) as Tab;
  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      <p><Link href="/producer" className="underline">Back to Producer</Link></p>
      <PageHeader title={e.name}
        sub={<span className="flex flex-wrap items-center gap-2">{[eventDates(e.starts_on, e.ends_on), [e.city, e.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}
          <Badge tone={e.status === "draft" ? "neutral" : e.status === "cancelled" ? "danger" : "ok"}>{STATUS_WORDS[e.status] ?? e.status}</Badge>
          {!a.isOwner && <Badge tone="teal">You&apos;re staff: {a.roles.join(", ").replace(/_/g, " ")}</Badge>}</span>}
        action={<ButtonLink href={`/producer/events/${e.id}/checkin`} variant="primary" icon="qr">Check in at the gate</ButtonLink>} />
      {sp.note === "image" && <p role="status" className="rounded-[12px] border border-gold-line bg-gold-soft px-4 py-3">The event was made, but a picture didn&apos;t upload. Add it again under Details.</p>}
      {sp.note === "copied" && <p role="status" className="rounded-[12px] border border-ok-line bg-ok-soft px-4 py-3">Copied as a draft. Check the dates, the classes and the prices, then publish it.</p>}
      <ArenaCard eventId={e.id} status={e.arena_status} note={e.arena_note} at={e.arena_status_at} tz={tz} />
      <Tabs label="Event sections" current={tab} items={tabs.map(([k, l]) => ({ key: k, label: l, href: `/producer/events/${e.id}?tab=${k}` }))} />
      <section aria-label={tabs.find(([k]) => k === tab)?.[1]} className="grid gap-7">
        {tab === "details" && <DetailsSection a={a} tz={tz} />}
        {tab === "classes" && <ClassesSection eventId={e.id} tz={tz} />}
        {tab === "entries" && <EntriesSection a={a} tz={tz} />}
        {tab === "draw" && <DrawSection eventId={e.id} tz={tz} pick={sp.class} />}
        {tab === "scoring" && <ScoringSection eventId={e.id} pick={sp.class} />}
        {tab === "money" && <MoneySection eventId={e.id} tz={tz} />}
        {tab === "sponsors" && <div className="grid gap-8"><SponsorsTab eventId={e.id} /><ThanksPanel eventId={e.id} /></div>}
        {tab === "notices" && <NoticesTab eventId={e.id} />}
        {tab === "awards" && <AwardsPanel eventId={e.id} />}
        {tab === "print" && <div className="grid gap-8"><FlyerCard eventId={e.id} /><PrintCenter eventId={e.id} /></div>}
        {tab === "staff" && <StaffSection a={a} tz={tz} />}
        {tab === "report" && <ReportSection eventId={e.id} />}
        {a.canRun && <OfficeExtras tab={tab} eventId={e.id} />}
      </section>
    </div>
  );
}
