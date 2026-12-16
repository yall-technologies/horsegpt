import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eventClasses, eventEntries, eventForOffice } from "@/lib/data/producer";
import { entryCode } from "@/lib/producer-core";
import { PageHeader } from "@/components/ui/page-header";
import { ErrorState } from "@/components/ui/error-state";
import { Card } from "@/components/ui/card";
import { CheckInBox } from "@/components/producer/checkin-box";

export const metadata: Metadata = { title: "Gate check-in" };

export default async function CheckInPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await eventForOffice(id);
  if (a === "error") return <ErrorState title="Check-in can't load right now" body="Try again in a minute." />;
  if (!a) notFound();
  const [entries, classes] = await Promise.all([eventEntries(id), eventClasses(id)]);
  const live = entries.rows.filter((e) => !["scratched", "cancelled"].includes(e.status));
  const recent = live.filter((e) => e.checked_in_at).sort((x, y) => (y.checked_in_at ?? "").localeCompare(x.checked_in_at ?? "")).slice(0, 8);
  const cname = (cid: string) => classes.rows.find((c) => c.id === cid)?.name ?? "";
  return (
    <div className="mx-auto grid max-w-[700px] gap-4">
      <p><Link href={`/producer/events/${id}?tab=entries`} className="underline">Back to {a.event.name}</Link></p>
      <PageHeader title="Gate check-in" sub={`${live.filter((e) => e.status === "checked_in").length} of ${live.length} runs checked in.`} />
      {entries.state === "error" ? <ErrorState title="Entries can't be read right now" body="Try again in a minute." /> : <CheckInBox eventId={id} />}
      <Card className="grid gap-2">
        <h2 className="text-[19px]">Just checked in</h2>
        {!recent.length ? <p className="text-[15.5px] text-muted">Nobody yet.</p> : (
          <ul className="grid gap-1">
            {recent.map((e) => <li key={e.id} className="text-[15.5px]"><span className="num font-semibold">{e.back_number ? `Back ${e.back_number}` : entryCode(e.id)}</span> · {e.rider_name} on {e.horse_name} · {cname(e.class_id)}</li>)}
          </ul>
        )}
      </Card>
    </div>
  );
}
