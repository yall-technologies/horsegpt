import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { classById, eventClasses, eventForOffice } from "@/lib/data/producer";
import { fmtTime, money } from "@/lib/producer-core";
import { LiveRefresh } from "@/components/events/live-refresh";
import { liveNumbers } from "@core/policy/live";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { announcerList, type AnnounceRow } from "../data/announcer-read";
import { publicSponsors } from "../data/sponsor-public";
import { takesRuns } from "../domain/round-kinds";
import { givesLine } from "../domain/sponsor-rules";
import { Line, Section, cardClass, linkClass } from "./section";

export const announcerMetadata: Metadata = { title: "Announcer" };

/** What to say about each run, in the order they go, big enough to read at a glance. */
export async function AnnouncerPage({ params }: { params: Promise<{ id: string; classId: string }> }) {
  const { id, classId } = await params;
  const a = await eventForOffice(id);
  if (a === "error") return <ErrorState title="The announcer screen can't load right now" body="Try again in a minute." />;
  if (!a) notFound();
  const k = await classById(classId);
  if (!k || k.event_id !== id) notFound();
  const [runs, sponsors, classes, set] = await Promise.all([announcerList(classId), publicSponsors(id), eventClasses(id), liveNumbers(["producer_board_seconds"])]);
  const others = classes.rows.filter((c) => c.id !== classId && !takesRuns(c.rides_as)); // a side pot has no riders of its own to call
  return (
    <div className="mx-auto grid max-w-[760px] gap-5">
      <LiveRefresh seconds={set.producer_board_seconds} />
      <p><Link href={`/producer/events/${id}`} className="inline-flex min-h-11 items-center underline">Back to {a.event.name}</Link></p>
      <PageHeader title={k.name} sub={Number(k.added_money_cents) > 0 ? <><span className="num">{money(k.added_money_cents)}</span> added</> : undefined} />
      {others.length > 0 && (
        <nav aria-label="Classes" className="flex flex-wrap gap-x-5">
          {others.map((c) => <Link key={c.id} href={`/producer/events/${id}/announcer/${c.id}`} className={`${linkClass} inline-flex min-h-11 items-center`}>{c.name}</Link>)}
        </nav>
      )}
      <Section id="next" title="Who is next">
        {runs.failed ? <ErrorState title="The draw can't be read right now" body="It tries again by itself." />
          : !runs.rows.length ? <Line>Nobody is waiting to run. Either the class isn&apos;t drawn yet, or every run is saved.</Line>
          : <ol className="grid gap-3">{runs.rows.map((r, i) => <RunToCall key={r.entry_id} r={r} first={i === 0} />)}</ol>}
      </Section>
      {sponsors.rows.length > 0 && (
        <Section id="thank" title="Sponsors to thank">
          <ul className="grid gap-2">
            {sponsors.rows.map((s) => (
              <li key={s.id} className={cardClass}>
                <p className="long-text text-[19px]"><strong>{s.name}</strong>{s.classes ? ` · ${s.classes.name}` : ""}</p>
                {givesLine(s.gives_for) && <p>{givesLine(s.gives_for)}</p>}
                {s.thanks_text && <p className="long-text">{s.thanks_text}</p>}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

function RunToCall({ r, first }: { r: AnnounceRow; first: boolean }) {
  const bred = r.sire && r.dam ? `${r.sire} x ${r.dam}` : r.sire ?? r.dam;
  return (
    <li className={`grid gap-1 rounded-[16px] border-2 p-4 ${first ? "border-teal bg-teal-soft" : "border-line bg-card"}`}>
      {r.drag_before && <p className="font-semibold">Drag before this run</p>}
      <p className="text-[16px]"><span className="num font-semibold">#{r.draw_position}</span>{r.back_number && <> · <span>Back</span> <span className="num">{r.back_number}</span></>}</p>
      <p className={`long-text font-bold leading-tight ${first ? "text-[30px]" : "text-[22px]"}`}>{r.rider_name ?? "Rider"}</p>
      {r.rider_from && <p className="text-[18px]"><span>From</span> {r.rider_from}</p>}
      <p className={`long-text ${first ? "text-[24px]" : "text-[19px]"}`}>{r.horse_name ?? "Horse"}</p>
      {bred && <p className="long-text text-[17px]">{bred}</p>}
      {r.best_seconds != null && <p className="text-[17px]"><span>Best time</span> <strong className="num">{fmtTime(Number(r.best_seconds))}</strong>{r.best_at ? `, ${r.best_at}` : ""}</p>}
      {Number(r.starts) > 0 && <p className="text-[17px]"><span>Runs on record</span> <span className="num">{Number(r.starts)}</span></p>}
      {r.last_line && <p className="long-text text-[17px]"><span>Last placed:</span> {r.last_line}</p>}
      {r.notes && <p className="long-text text-[16px] text-muted"><span>Note to the office:</span> {r.notes}</p>}
    </li>
  );
}
