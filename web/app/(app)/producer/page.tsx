import type { Metadata } from "next";
import Link from "next/link";
import { CLAIM_FIELDS } from "@/lib/community-core";
import { findEventsToClaim, producerAccount, producerDisputes, producerEvents, type ProducerAccount, type ProducerDispute, type ProducerEvent } from "@/lib/data/community";
import { Badge } from "@/components/ui/badge";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { TrustChip } from "@/components/records/trust-chip";
import { ActionForm } from "@/components/community/action-form";
import { EvidenceList } from "@/components/community/evidence-list";
import { applyAction, claimEventAction, publishAction, respondAction } from "./actions";
import { myOrgEvents, myProducerApp, seasonReport } from "@/lib/data/producer";
import { OrgSection } from "./org-section";

export const metadata: Metadata = { title: "Producer" };

const dates = (a: string | null, b: string | null) => {
  const f = (x: string) => new Date(`${x}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  return a ? (b && b !== a ? `${f(a)} to ${f(b)}` : f(a)) : "Dates not posted";
};

// For producers and show secretaries: claim your events, publish official results, answer disputes.
export default async function ProducerPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const year = new Date().getFullYear();
  const [acct, events, disputes, found, app, org, season] = await Promise.all([producerAccount(), producerEvents(), producerDisputes(), findEventsToClaim(q), myProducerApp(), myOrgEvents(), seasonReport(year)]);
  const verified = acct.account?.status === "verified";
  return (
    <div className="mx-auto grid max-w-[1000px] gap-6">
      <PageHeader title="Producer"
        sub={<>Run your events: entries, draw, scoring, payouts and the office book. Claim past events, publish official results and answer disputes. Results you publish show as <TrustChip level={2} className="align-[1px]" />.</>}
        action={<ButtonLink href="/producer/events/new" variant="primary" icon="plus">Create an event</ButtonLink>} />

      <OrgSection app={app} org={org} season={season.rows} year={year} />

      {acct.state === "ok" && <AccountCard account={acct.account} state={acct.state} />}

      <section aria-labelledby="ev-h" className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="ev-h" className="min-w-0 flex-1">Results you&apos;ve claimed</h2>
          <ButtonLink href="/add-results?how=csv" variant="secondary" icon="plus" size="sm">Upload a results sheet</ButtonLink>
        </div>
        {events.state === "error" ? <ErrorState title="Your events can't be read right now" body="Nothing is lost. Try again in a minute." />
          : !events.rows.length ? <EmptyState icon="flag" title="No events yet" body="Find your event below and claim it. Staff confirm it's yours, then you can publish its results." />
          : <ul className="grid gap-3">{events.rows.map((e) => <li key={e.event_id}><EventRow e={e} verified={verified} /></li>)}</ul>}
      </section>

      <section aria-labelledby="dis-h" className="grid gap-3">
        <h2 id="dis-h">Disputes on your events{disputes.rows.length ? ` (${disputes.rows.length})` : ""}</h2>
        {disputes.state === "error" ? <ErrorState title="Disputes can't be read right now" body="Try again in a minute." />
          : !disputes.rows.length ? <p className="rounded-[12px] border border-line bg-card px-4 py-3 text-[15.5px]">No open disputes on your events.</p>
          : <ul className="grid gap-3">{disputes.rows.map((d) => <li key={d.id}><DisputeRow d={d} /></li>)}</ul>}
      </section>

      <section aria-labelledby="find-h" className="grid gap-3">
        <h2 id="find-h">Claim an event</h2>
        <form method="get" className="flex flex-wrap items-end gap-2" role="search">
          <Field label="Event name" htmlFor="find-q" className="min-w-0 flex-1">
            <TextInput id="find-q" name="q" defaultValue={q} placeholder="For example: Winter Series" autoComplete="off" />
          </Field>
          <button type="submit" className={buttonClass("secondary", "md", "w-full md:w-auto")}>Find event</button>
        </form>
        {q.trim().length >= 2 && (found.state === "error" ? <ErrorState title="Events can't be searched right now" body="Try again in a minute." />
          : !found.rows.length ? <p className="text-[15.5px]">No events match &quot;{q}&quot;. If it&apos;s not listed yet, upload its results sheet and we&apos;ll add the event.</p>
          : (
            <ul className="grid gap-2">
              {found.rows.map((e) => (
                <li key={e.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-4 md:grid-cols-[1fr_auto] md:items-center">
                  <div className="min-w-0">
                    <p className="font-semibold long-text">{e.name}</p>
                    <p className="text-[15px] text-muted">{[dates(e.starts_on, null), e.city, e.producer].filter(Boolean).join(" · ")}</p>
                  </div>
                  {e.my_claim ? <Badge tone={e.my_claim === "verified" ? "ok" : "neutral"}>{e.my_claim === "verified" ? "Yours" : e.my_claim === "pending" ? "Claim being checked" : "Claim not accepted"}</Badge>
                    : <ActionForm action={claimEventAction} hidden={{ event: e.id }} submit={<>Claim this event<span className="sr-only">: {e.name}</span></>} variant="secondary" />}
                </li>
              ))}
            </ul>
          ))}
      </section>
    </div>
  );
}

function AccountCard({ account, state }: { account: ProducerAccount | null; state: string }) {
  if (account?.status === "verified") {
    return <p className="flex items-center gap-2 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-4 py-3 font-semibold"><Icon name="shield" className="text-ok" />{account.name} is a verified producer.</p>;
  }
  if (account?.status === "pending") {
    return (
      <Card tone="cream" className="grid gap-1">
        <p className="font-semibold">We&apos;re checking {account.name}.</p>
        <p className="text-[15.5px]">You can claim events and upload results now. They count as Producer verified once staff confirm you run these events.</p>
      </Card>
    );
  }
  return (
    <Card tone="cream" className="grid gap-3">
      <h2>Become a verified producer</h2>
      <p className="text-[15.5px]">Free. Staff check by hand that you run the events, then results you post or confirm count as Producer verified. Anyone can still add results; this is for the people who run the show.</p>
      {state === "missing" && <p className="text-[15px] text-muted">Producer accounts aren&apos;t switched on yet. You can fill this in; if it doesn&apos;t send, try again later.</p>}
      <ActionForm action={applyAction} submit="Ask to be verified">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Name your events run under" htmlFor="pa-name"><TextInput id="pa-name" name="name" required autoComplete="organization" /></Field>
          <Field label="Website or page (optional)" htmlFor="pa-site"><TextInput id="pa-site" name="website" type="url" inputMode="url" placeholder="https://" /></Field>
        </div>
        <Field label="Anything that helps us check (optional)" htmlFor="pa-note"><TextArea id="pa-note" name="note" maxLength={280} placeholder="For example: association you're approved with" /></Field>
      </ActionForm>
    </Card>
  );
}

function EventRow({ e, verified }: { e: ProducerEvent; verified: boolean }) {
  const toPublish = Math.max(0, e.results_count - e.official_count - e.disputed_count); // disputed ones wait for review
  return (
    <article aria-labelledby={`e-${e.event_id}`} className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 id={`e-${e.event_id}`} className="long-text">{e.name}</h3>
          <p className="text-[15px] text-muted">{[dates(e.starts_on, e.ends_on), e.city].filter(Boolean).join(" · ")}</p>
        </div>
        <Badge tone={e.claim_status === "verified" ? "ok" : "neutral"}>{e.claim_status === "verified" ? "Yours" : "Claim being checked"}</Badge>
      </div>
      <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {[["Results", e.results_count], ["Official", e.official_count], ["Pending", e.pending_count], ["Disputed", e.disputed_count]].map(([k, v]) => (
          <div key={k} className="rounded-[12px] bg-side px-3 py-2"><dt className="text-[13.5px] text-muted">{k}</dt><dd className="text-[20px] font-bold num">{v}</dd></div>
        ))}
      </dl>
      {e.member_added_count > 0 && <p className="text-[15px]">{e.member_added_count} of these were added by members from photos or sheets. Publishing confirms them as yours.</p>}
      {e.published_at && <p className="text-[15px]">Last published {dates(e.published_at.slice(0, 10), null)}.</p>}
      <div className="flex flex-wrap items-start gap-2">
        {verified && e.claim_status === "verified" && toPublish > 0 ? (
          <ActionForm action={publishAction} hidden={{ event: e.event_id }} submit={<>Publish {toPublish} as official<span className="sr-only">: {e.name}</span></>} />
        ) : !verified || e.claim_status !== "verified" ? (
          <p className="text-[15px] text-muted">You can publish once your account and this event are checked.</p>
        ) : null}
        <Link href={`/add-results?how=csv&event=${e.event_id}&name=${encodeURIComponent(e.name)}`} className={buttonClass("secondary", "md")}>
          Upload results sheet<span className="sr-only"> for {e.name}</span>
        </Link>
      </div>
    </article>
  );
}

function DisputeRow({ d }: { d: ProducerDispute }) {
  const field = CLAIM_FIELDS.find((f) => f.key === d.field)?.label ?? d.field;
  return (
    <article aria-labelledby={`d-${d.id}`} className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <div>
        <Badge tone="warn"><Icon name="clock" size={15} />Disputed: evidence under review</Badge>
        <h3 id={`d-${d.id}`} className="mt-2 long-text">{field} · {d.target_label}</h3>
        <p className="text-[15px] text-muted">{d.event_name}</p>
      </div>
      <p className="text-[16px]"><span className="text-muted">Record shows </span><strong className="num">{d.current_value ?? "not listed"}</strong><span className="text-muted">, claim says </span><strong className="num">{d.proposed_value}</strong></p>
      {d.reason && <p className="text-[15.5px]">{d.reason}</p>}
      <EvidenceList evidence={d.evidence} link={d.link} />
      <ActionForm action={respondAction} hidden={{ claim: d.id }} submit="Send reply">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Your answer" htmlFor={`ans-${d.id}`}>
            <Select id={`ans-${d.id}`} name="answer" defaultValue="confirm">
              <option value="confirm">The claim is right</option>
              <option value="correct">Both are wrong: here&apos;s the right value</option>
              <option value="comment">The record is right: add a comment</option>
            </Select>
          </Field>
          <Field label="Right value (if neither)" htmlFor={`val-${d.id}`}><TextInput id={`val-${d.id}`} name="value" /></Field>
        </div>
        <Field label="Note for the reviewers" htmlFor={`note-${d.id}`}><TextArea id={`note-${d.id}`} name="note" maxLength={280} /></Field>
      </ActionForm>
    </article>
  );
}
