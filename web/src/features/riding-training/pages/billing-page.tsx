import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { longDate } from "@/lib/care-dates";
import { listLogs } from "../data/rides";
import { billableByClient, minutesWords, rideAmountCents } from "../domain/ride-core";

const ALL_LOGS = 2000;

export const billingMetadata: Metadata = { title: "Rides to bill" };
const money = (c: number) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Rides marked billable, added up per client, so billing someone you rode for is a look-and-copy job.
export async function BillingPage() {
  const logs = await listLogs({ limit: ALL_LOGS });
  const header = <PageHeader title="Rides to bill" sub="Rides you marked billable, by who you rode for. Mark a ride billable when you save or change it." />;
  if (logs.failed) return <>{header}<ErrorState title="Rides didn't load" body="Reload the page to try again." /></>;
  const rows = logs.rows.filter((l) => l.billable);
  if (!rows.length) return <>{header}<EmptyState icon="doc" title="No billable rides yet" body="When you track or log a ride, turn on 'I can bill for this ride' and add who it was for and your rate." action={{ label: "Track a ride", href: "/ride/track" }} /></>;
  const clients = billableByClient(rows);
  return (
    <>
      {header}
      <div className="grid gap-4">
        {clients.map((c) => (
          <Card key={c.client}>
            <h2 className="long-text text-[19px]">{c.client}</h2>
            <p className="num text-[26px] font-semibold">{money(c.cents)}</p>
            <p className="text-muted">{c.rides} ride{c.rides === 1 ? "" : "s"} · {minutesWords(c.minutes)}{c.unpriced ? ` · ${c.unpriced} without a rate or time (not counted)` : ""}</p>
            <ul className="mt-3 grid gap-1">
              {rows.filter((l) => (l.riding_for?.trim() || "No client named") === c.client).map((l) => {
                const a = rideAmountCents(l);
                return <li key={l.id}><Link href={`/ride/${l.id}`} className="flex min-h-12 items-center justify-between gap-3 no-underline"><span>{longDate(l.on_date)}{l.minutes ? ` · ${minutesWords(l.minutes)}` : ""}</span><span className="num font-semibold">{a != null ? money(a) : "No rate"}</span></Link></li>;
              })}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}
