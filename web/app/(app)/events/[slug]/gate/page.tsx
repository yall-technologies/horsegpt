import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { gatePasses } from "@/lib/data/events";
import { getTz } from "@/lib/tz";
import { safeTz } from "@/lib/care-dates";
import { checkinCode, checkinPayload, dateRange, ENTRY_STATUS, when } from "@/lib/events-core";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { QrCode } from "@/components/events/qr";

export const metadata: Metadata = { title: "Gate pass" };

// Check-in at the gate: one big pass per entry. The office scans the QR or types the 8-letter code.
export default async function GatePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{3,90}$/.test(slug)) notFound();
  const r = await gatePasses(slug);
  if (r.failed) return <ErrorState title="Your gate pass can't be read right now" body="Try again in a minute. The office can also find you by name." />;
  if (!r.found) notFound();
  const tz = safeTz(r.rows[0]?.event.timezone ?? (await getTz()));
  return (
    <div className="mx-auto grid max-w-[560px] gap-5">
      <nav aria-label="Breadcrumb" className="text-[15px]"><Link href={`/events/${slug}`} className="font-semibold text-teal-dark underline underline-offset-4">Back to the event</Link></nav>
      <div>
        <h1>Gate pass</h1>
        {r.rows[0] && <p className="text-muted">{r.rows[0].event.name} · {dateRange(r.rows[0].event.starts_on, r.rows[0].event.ends_on)}</p>}
      </div>
      {r.rows.length === 0 ? (
        <EmptyState icon="qr" title="No entries to check in" body="Enter a class first. Your pass shows here with a code the gate can scan." action={{ label: "Enter this event", href: `/events/${slug}#enter` }} />
      ) : (
        <ul className="grid gap-5">
          {r.rows.map(({ entry: x }) => (
            <li key={x.id} className="grid justify-items-center gap-3 rounded-[20px] border-2 border-ink bg-card p-5 text-center">
              <p className="text-[19px] font-semibold long-text">{x.class_name}</p>
              <p className="text-[17px]">{x.horse_name ?? "Your horse"}{x.rider_name ? ` · ${x.rider_name}` : ""}</p>
              <QrCode text={checkinPayload(x.id)} label={`Check-in code for ${x.class_name}, ${x.horse_name ?? "your horse"}`} />
              <div className="grid gap-0.5">
                <p className="text-[14px] font-semibold uppercase tracking-wide text-muted">Entry code</p>
                <p className="font-mono text-[40px] font-bold leading-none tracking-[0.12em] num" data-testid="entry-code">{checkinCode(x.id)}</p>
              </div>
              <div className="grid gap-0.5">
                <p className="text-[14px] font-semibold uppercase tracking-wide text-muted">Back number</p>
                <p className="text-[48px] font-bold leading-none num" data-testid="back-number">{x.back_number ?? "–"}</p>
                {!x.back_number && <p className="text-[15px] text-muted">The office gives you one at check-in.</p>}
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <Badge tone={x.status === "checked_in" ? "ok" : "neutral"}>{ENTRY_STATUS[x.status] ?? x.status}</Badge>
                {x.draw_position && <Badge>Draw #{x.draw_position}</Badge>}
                {x.ride_at && <Badge>{when(x.ride_at, tz)}</Badge>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[15px] text-muted">Turn your screen brightness up at the gate. The office can also find you by name or code.</p>
    </div>
  );
}
