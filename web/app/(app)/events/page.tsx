import Link from "next/link";
import type { Metadata } from "next";
import { listEvents } from "@/lib/data/results";
import { eventStatus } from "@/lib/results-core";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { Icon } from "@/components/ui/icons";
import { EventCardView } from "@/components/records";

export const metadata: Metadata = { title: "Events" };

export default async function EventsPage() {
  const r = await listEvents();
  if (!r.ok) return <><PageHeader title="Events" /><ErrorState title={r.missing ? "Events aren't switched on yet" : "Events can't be read right now"} body={r.error} /></>;
  if (!r.data.length) {
    return (
      <>
        <PageHeader title="Events" />
        <EmptyState icon="flag" title="No events yet" body="Events from your results and uploads show here, with when entries close. Add a flyer or a results sheet in chat." action={{ label: "Add a flyer in chat", href: "/chat?attach=1" }} />
      </>
    );
  }
  const now = new Date();
  const withStatus = r.data.map((e) => ({ e, s: eventStatus(e, now) }));
  const closing = withStatus.filter((x) => x.s.key === "closes").sort((a, b) => (a.e.entriesCloseAt ?? "").localeCompare(b.e.entriesCloseAt ?? ""));
  const live = withStatus.filter((x) => x.s.key === "live");
  const ahead = withStatus.filter((x) => ["open", "upcoming"].includes(x.s.key)).sort((a, b) => (a.e.startsOn ?? "").localeCompare(b.e.startsOn ?? ""));
  const past = withStatus.filter((x) => ["results", "final", "past"].includes(x.s.key));
  const list = (title: string, items: typeof withStatus, id: string) => items.length > 0 && (
    <section aria-labelledby={id} className="grid grid-cols-1 gap-3">
      <h2 id={id}>{title}</h2>
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">{items.map(({ e }) => <EventCardView key={e.id} e={e} now={now} />)}</ul>
    </section>
  );
  return (
    <>
      <PageHeader title="Events" sub="Live now, entries closing, and results from your horses' events." />
      {closing.length > 0 && (
        <div role="status" className="mb-5 flex gap-3 rounded-[16px] border border-gold-line bg-gold-soft px-4 py-3.5">
          <Icon name="bell" className="mt-1 text-gold-ink" />
          <div>
            <p className="font-semibold">Entries closing soon</p>
            <ul className="mt-1 grid grid-cols-1 gap-0.5">
              {closing.map(({ e, s }) => <li key={e.id}>{e.name}: <strong>{s.label.toLowerCase()}</strong>{e.entered ? " · you're entered" : ""}</li>)}
            </ul>
          </div>
        </div>
      )}
      <div className="grid grid-cols-1 gap-7">
        {list("Live now", live, "live")}
        {list("Entries closing", closing, "closing")}
        {list("Coming up", ahead, "ahead")}
        {list("Results", past, "past")}
      </div>
      <p className="mt-7 text-[15.5px] text-muted">
        Have a results sheet or entry confirmation?{" "}
        <Link href="/chat?attach=1" className="inline-flex min-h-12 items-center font-semibold text-teal-dark underline underline-offset-4">Add it in chat</Link>
      </p>
    </>
  );
}
