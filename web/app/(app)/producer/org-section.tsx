import Link from "next/link";
import type { Loaded } from "@/lib/data/safe";
import type { MyEvent, ProducerApp, SeasonRow } from "@/lib/data/producer";
import { STATUS_WORDS, eventDates, money } from "@/lib/producer-core";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icons";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { applyProducerAction } from "./office-actions";

// Events I run: my producer approval, my events (owned or staffed) and this season's totals.
export function OrgSection({ app, org, season, year }: { app: { app: ProducerApp | null; isProducer: boolean }; org: Loaded<MyEvent>; season: SeasonRow[]; year: number }) {
  return (
    <>
      <ApprovalCard app={app.app} isProducer={app.isProducer} />
      <section aria-labelledby="run-h" className="grid gap-3">
        <h2 id="run-h">Events you run</h2>
        {org.state === "error" ? <ErrorState title="Your events can't be read right now" body="Nothing is lost. Try again in a minute." />
          : !org.rows.length ? <EmptyState icon="flag" title="No events yet" body="Create your event, add classes and prices, then publish it. Staff you add see it here too." action={{ label: "Create an event", href: "/producer/events/new" }} />
          : (
            <ul className="grid gap-2">
              {org.rows.map((e) => (
                <li key={e.id}>
                  <Link href={`/producer/events/${e.id}`} className="grid gap-1 rounded-[14px] border border-line bg-card p-4 no-underline hover:bg-soft md:grid-cols-[1fr_auto] md:items-center">
                    <span className="min-w-0">
                      <span className="block font-semibold text-ink long-text underline">{e.name}</span>
                      <span className="block text-[15px] text-muted">{[eventDates(e.starts_on, e.ends_on), [e.city, e.state].filter(Boolean).join(", "), e.role === "owner" ? null : `You're ${e.role.replace("_", " ")}`].filter(Boolean).join(" · ")}</span>
                    </span>
                    <Badge tone={e.status === "draft" ? "neutral" : e.status === "cancelled" ? "danger" : "ok"}>{STATUS_WORDS[e.status] ?? e.status}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
      </section>
      {season.length > 0 && (
        <section aria-labelledby="season-h" className="grid gap-2">
          <h2 id="season-h" className="text-[19px]">{year} season</h2>
          <div tabIndex={0} role="region" aria-label="Table (scrolls sideways on small screens)" className="overflow-x-auto rounded-[12px] border border-line bg-card">
            <table className="w-full border-collapse text-left text-[15.5px]">
              <caption className="sr-only">Your events this season</caption>
              <thead className="bg-side text-[14px]"><tr>{["Event", "Entries", "Riders", "Fees", "Paid out"].map((h) => <th key={h} scope="col" className="px-3 py-2">{h}</th>)}</tr></thead>
              <tbody>
                {season.map((r) => (
                  <tr key={r.event_id} className="border-t border-line">
                    <td className="px-3 py-2">{r.event_name}</td><td className="px-3 py-2 num">{r.entries}</td><td className="px-3 py-2 num">{r.riders}</td>
                    <td className="px-3 py-2 num">{money(r.fees_cents)}</td><td className="px-3 py-2 num">{money(r.paid_out_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

function ApprovalCard({ app, isProducer }: { app: ProducerApp | null; isProducer: boolean }) {
  if (isProducer) {
    return <p className="flex items-center gap-2 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-4 py-3 font-semibold"><Icon name="shield" className="text-ok" />{app?.org_name ? `${app.org_name} is an approved producer.` : "You're an approved producer."} You can publish events.</p>;
  }
  if (app?.status === "pending") {
    return (
      <Card tone="cream" className="grid gap-1" id="apply">
        <p className="font-semibold">We&apos;re checking {app.org_name}.</p>
        <p className="text-[15.5px]">Build your event as a draft now. You can publish it once staff approve you, usually within a few days.</p>
      </Card>
    );
  }
  return (
    <Card tone="cream" className="grid gap-3" id="apply">
      <h2>Apply to run events</h2>
      {app?.status === "rejected" && <p className="text-[15.5px]">Your last application wasn&apos;t approved{app.review_note ? `: ${app.review_note}` : "."} You can apply again.</p>}
      <p className="text-[15.5px]">Free. Staff check by hand that you run events, then you can publish them, take entries, draw, score and post official results.</p>
      <OfficeForm action={applyProducerAction} submit="Send application" label="Apply to run events">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Name your events run under" htmlFor="pr-org"><TextInput id="pr-org" name="org" required maxLength={120} autoComplete="organization" /></Field>
          <Field label="Website or page (optional)" htmlFor="pr-site"><TextInput id="pr-site" name="website" type="url" inputMode="url" placeholder="https://" /></Field>
        </div>
        <Field label="About your events (optional)" htmlFor="pr-about"><TextArea id="pr-about" name="about" maxLength={2000} placeholder="For example: monthly 4D jackpots, NBHA approved" /></Field>
      </OfficeForm>
    </Card>
  );
}
