import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { getTz } from "@core/config/tz";
import { safeTz } from "@/lib/care-dates";
import { whenIn } from "@/lib/producer-core";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { eventsIRun, mySheets, type SheetListRow } from "../data/sheet-read";
import { sheetState } from "../domain/sheet-words";
import { Section, cardClass, linkClass, summaryClass } from "./section";

export const sheetListMetadata: Metadata = { title: "Results sheets" };

const uploadHref = (eventId?: string) => `/add-results?how=csv${eventId ? `&event=${eventId}` : ""}`;

export async function SheetListPage() {
  if (!(await getMe())) redirect("/sign-in");
  const mine = await eventsIRun();
  const sheets = await mySheets(mine.events);
  const tz = safeTz(await getTz());
  return (
    <div className="mx-auto grid max-w-[900px] gap-5">
      <p><Link href="/producer" className={linkClass}>Back to Producer</Link></p>
      <PageHeader title="Results sheets" sub="Sheets you added, and sheets for events you run."
        action={<ButtonLink href={uploadHref()} variant="primary">Add a results sheet</ButtonLink>} />
      {(sheets.failed || mine.failed) && <ErrorState title="Some sheets can't be read right now" body="Nothing is lost. Try again in a minute." />}
      {!sheets.failed && !sheets.rows.length && <EmptyState icon="doc" title="No results sheets yet" body="A timing file you bring in for an event shows up here." />}
      {sheets.rows.length > 0 && <ul className="grid gap-3">{sheets.rows.map((s) => <SheetCard key={s.id} s={s} tz={tz} />)}</ul>}
      {mine.events.length > 0 && (
        <Section id="add" title="Add results for one event">
          <details className={cardClass}>
            <summary className={summaryClass}>Pick the event</summary>
            <ul className="grid gap-1">
              {mine.events.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-x-4">
                  <span className="min-w-0 flex-1 font-semibold">{e.name}</span>
                  <Link className={summaryClass} href={uploadHref(e.id)}>Add a sheet<span className="sr-only"> for {e.name}</span></Link>
                  <Link className={summaryClass} href={`/event/${e.id}/manage?tab=timing`}>Bring in a timing file<span className="sr-only"> for {e.name}</span></Link>
                </li>
              ))}
            </ul>
          </details>
        </Section>
      )}
    </div>
  );
}

function SheetCard({ s, tz }: { s: SheetListRow; tz: string }) {
  const name = s.file_name ?? "Results sheet";
  return (
    <li className={cardClass}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="min-w-0 flex-1 break-words text-[18px]">{name}</h2>
        <Badge tone={s.status === "published" ? "ok" : s.status === "revoked" ? "danger" : "warn"}>{sheetState(s.status)}</Badge>
      </div>
      <p className="text-[15.5px]">{s.event_name ?? "No event picked"}</p>
      <p className="text-[15px] text-muted">Added {whenIn(s.created_at, tz)} · Version {s.version}</p>
      <p className="text-[15px] num">
        {s.rows === null ? "Rows can't be counted right now" : `Rows: ${s.rows}`}
        {s.problems ? <strong className="text-error"> · Rows with problems: {s.problems}</strong> : null}
      </p>
      <Link href={`/producer/sheets/${s.id}`} className={summaryClass}>Open sheet<span className="sr-only">: {name}</span></Link>
    </li>
  );
}
