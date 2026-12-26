import Link from "next/link";
import type { Loaded } from "@core/data/safe";
import type { MyEvent, ProducerApp, SeasonRow } from "@/lib/data/producer";
import { STATUS_WORDS, eventDates, money } from "@/lib/producer-core";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { CopyEventRow, StartSteps } from "@features/producer-office/server";
import { applyProducerAction } from "./office-actions";

// Events I run: my producer approval, my events (owned or staffed) and this season's totals.
export function OrgSection({ app, org, season, year }: { app: { app: ProducerApp | null; isProducer: boolean }; org: Loaded<MyEvent>; season: SeasonRow[]; year: number }) {
  return (
    <>
      <ApprovalCard app={app.app} isProducer={app.isProducer} />
      <section aria-labelledby="run-h" className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="run-h" className="min-w-0 flex-1">Events you run</h2>
          <Link href="/producer/series" className="inline-flex min-h-11 items-center font-semibold text-teal-dark underline underline-offset-4">Points series</Link>
        </div>
        {org.state === "error" ? <ErrorState title="Your events can't be read right now" body="Nothing is lost. Try again in a minute." />
          : !org.rows.length ? <StartSteps isProducer={app.isProducer} />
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
                  <CopyEventRow e={e} />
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
