import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eventClasses, eventEntries, eventForOffice, gateCogginsFor } from "@/lib/data/producer";
import { gateCoggins } from "@features/uploads-documents";
import { safeTz } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { Badge } from "@core/ui/badge";
import { checkedIn, entryCode, horsesOf } from "@/lib/producer-core";
import { PageHeader } from "@core/ui/page-header";
import { ErrorState } from "@core/ui/error-state";
import { Card } from "@core/ui/card";
import { OfferCodeCheck } from "./offer-code-check";
import { DayCheckInBox } from "./day-check-in-box";

const RECENT = 8;
export const checkInMetadata: Metadata = { title: "Gate check-in" };

export async function CheckInPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await eventForOffice(id);
  if (a === "error") return <ErrorState title="Check-in can't load right now" body="Try again in a minute." />;
  if (!a) notFound();
  const [entries, classes, cg] = await Promise.all([eventEntries(id), eventClasses(id), gateCogginsFor(id)]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: safeTz(a.event.timezone ?? (await getTz())) });
  const papers = (entryId: string) => { const r = cg.byEntry.get(entryId); return gateCoggins(r ? { testedOn: r.tested_on, expiresOn: r.expires_on, result: r.result } : null, today); };
  const live = entries.rows.filter((e) => !["scratched", "cancelled"].includes(e.status));
  const inNow = live.filter(checkedIn);
  const recent = [...inNow].sort((x, y) => (y.checked_in_at ?? "").localeCompare(x.checked_in_at ?? "")).slice(0, RECENT);
  const missing = cg.failed ? null : horsesOf(live.filter((e) => !papers(e.id).good));
  const noPapers = missing?.length;
  const cname = (cid: string) => classes.rows.find((c) => c.id === cid)?.name ?? "";
  return (
    <div className="mx-auto grid max-w-[700px] gap-4">
      <p><Link href={`/producer/events/${id}?tab=entries`} className="underline">Back to {a.event.name}</Link></p>
      <PageHeader title="Gate check-in" sub={`${inNow.length} of ${live.length} runs checked in.`} />
      {entries.state === "error" ? <ErrorState title="Entries can't be read right now" body="Try again in a minute." /> : <DayCheckInBox eventId={id} />}
      {noPapers != null && <p className="text-[15.5px]" data-testid="gate-papers">Coggins check: {noPapers === 0 ? "every entered horse has a current negative Coggins on file." : `${noPapers} entered horse${noPapers === 1 ? " has" : "s have"} no current negative Coggins on file. Ask to see the paper at the gate.`}</p>}
      {missing && missing.length > 0 && (
        <details className="rounded-[14px] border border-line bg-card px-4 text-[15.5px]">
          <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Which horses</summary>
          <ul className="grid gap-1 pb-3">{missing.map((h) => <li key={h.key} className="long-text">{h.horse} · {h.rider}</li>)}</ul>
        </details>
      )}
      <Card className="grid gap-2">
        <h2 className="text-[19px]">Just checked in</h2>
        {!recent.length ? <p className="text-[15.5px] text-muted">Nobody yet.</p> : (
          <ul className="grid gap-1">
            {recent.map((e) => <li key={e.id} className="flex flex-wrap items-center gap-2 text-[15.5px]"><span className="num font-semibold">{e.back_number ? `Back ${e.back_number}` : entryCode(e.id)}</span> · {e.rider_name} on {e.horse_name} · {cname(e.class_id)}
              {!cg.failed && (() => { const p = papers(e.id); return <Badge tone={p.state === "ok" ? "ok" : p.state === "soon" ? "warn" : "danger"}>{p.words}</Badge>; })()}</li>)}
          </ul>
        )}
      </Card>
      <OfferCodeCheck eventId={id} />
    </div>
  );
}
