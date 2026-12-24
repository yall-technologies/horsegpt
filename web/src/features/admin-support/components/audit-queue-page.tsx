import type { Metadata } from "next";
import Link from "next/link";
import { CLAIM_FIELDS, CLAIM_STATUS, VOTES_PER_DAY, canVote } from "@/lib/community-core";
import { auditQueue, myReputation, type AuditItem } from "@/lib/data/community";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Field, Select, TextArea } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { AuditVote } from "@/components/community/audit-vote";
import { EvidenceList } from "@/components/community/evidence-list";
import { RepCard } from "@/components/community/rep-card";
import { decideAction } from "../services/decide-action";
import { voteAction } from "../services/vote-action";

export const metadata: Metadata = { title: "Audit queue" };

const WHY: Record<AuditItem["queue_reason"], string> = {
  appeal: "A member's claim", random: "Random check of a new upload", high_value: "Changes a top horse or sire", data_test: "Data test",
};
const fieldLabel = (k: string) => CLAIM_FIELDS.find((f) => f.key === k)?.label ?? k;

// Claims for trusted members to check: the claim, the proof and the current value side by side, then a vote.
export async function AuditPage() {
  // Members who can't vote yet only see how voting opens: the queue itself isn't read for them.
  const rep = await myReputation();
  const r = rep.rep;
  const header = (
    <PageHeader title="Audit queue" sub="Check claims against their proof. Labels stay about the process: say what the proof shows, never who's at fault.">
      {canVote(r.rights) && <p className="mt-2 text-[15px] num">{r.votesToday} of {VOTES_PER_DAY} votes used today.</p>}
    </PageHeader>
  );
  if (!canVote(r.rights)) {
    return (
      <div className="mx-auto grid max-w-[860px] gap-5">
        {header}
        <Card tone="cream" className="grid gap-2">
          <h2>Voting opens with accepted work</h2>
          <p>Members can vote after 14 days and 10 accepted additions or fixes. Trust comes from work that holds up, not from clicks.</p>
          <p><Link href="/add-results">Add missing results</Link> or report a wrong one with proof to get started.</p>
        </Card>
        <RepCard rep={r} notBuilt={rep.state === "missing"} />
      </div>
    );
  }
  const q = await auditQueue();
  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      {header}
      {q.state === "error" && <ErrorState title="The queue can't be read right now" body="Nothing is lost. Try again in a minute." />}
      {q.state !== "error" && !q.rows.length && (
        <EmptyState icon="shield" title={q.state === "missing" ? "The audit queue isn't switched on yet" : "Nothing to check right now"}
          body={q.state === "missing" ? "Claims and random checks will show up here once community records are switched on." : "New claims and random checks land here. Thanks for keeping records honest."} />
      )}
      <ul className="grid gap-4">
        {q.rows.map((c) => <li key={c.id}><AuditCard c={c} trusted={r.rights === "trusted" || r.rights === "staff"} staff={r.rights === "staff"} /></li>)}
      </ul>
    </div>
  );
}

function AuditCard({ c, trusted, staff }: { c: AuditItem; trusted: boolean; staff: boolean }) {
  const label = c.target_label;
  return (
    <article aria-labelledby={`a-${c.id}`} className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <header className="grid gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={c.queue_reason === "data_test" ? "warn" : "neutral"}>{WHY[c.queue_reason]}</Badge>
          <Badge tone={CLAIM_STATUS[c.status].tone}>{CLAIM_STATUS[c.status].label}</Badge>
          {c.locked && <Badge tone="neutral"><Icon name="lock" size={15} />Locked: trusted auditors only</Badge>}
        </div>
        <h2 id={`a-${c.id}`} className="text-[18px] long-text">{fieldLabel(c.field)} on {label}</h2>
      </header>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-[12px] border border-line p-3.5">
          <p className="text-[14px] font-semibold text-muted">The record shows</p>
          <p className="text-[22px] font-bold num">{c.current_value ?? "Not listed"}</p>
        </div>
        <div className="rounded-[12px] border-[1.5px] border-ink p-3.5">
          <p className="text-[14px] font-semibold text-muted">The claim says</p>
          <p className="text-[22px] font-bold num">{c.proposed_value}</p>
          {c.reason && <p className="mt-1 text-[15.5px]">{c.reason}</p>}
        </div>
      </div>
      <section aria-label="Proof" className="grid gap-2">
        <h3>Proof</h3>
        <EvidenceList evidence={c.evidence} link={c.link} />
      </section>
      <p className="text-[15px] num">Votes so far: {c.votes_agree} agree · {c.votes_disagree} disagree · {c.votes_cant_tell} can&apos;t tell</p>
      {c.recused ? (
        <p className="rounded-[12px] bg-side px-3.5 py-3 text-[15.5px]"><span className="font-semibold">You can&apos;t vote on this one. </span>{c.recuse_reason ?? "You're connected to this horse or class."} You can still add proof by filing your own claim.</p>
      ) : c.my_vote ? (
        <p className="flex items-center gap-2 rounded-[12px] bg-side px-3.5 py-3 font-semibold"><Icon name="check" className="text-ok" />You voted: {c.my_vote === "cant_tell" ? "can't tell" : c.my_vote}.</p>
      ) : c.locked && !trusted ? (
        <p className="rounded-[12px] bg-side px-3.5 py-3 text-[15.5px]">This record is locked to trusted auditors and staff.</p>
      ) : (
        <AuditVote claimId={c.id} action={voteAction} label={`${fieldLabel(c.field)} on ${label}`} />
      )}
      {staff && c.field === "not_me" && (
        <p className="text-[15.5px]">If the claim is right, <Link href={`/admin/same-names?${new URLSearchParams({ status: "joined", q: label })}`} className="inline-flex min-h-11 items-center font-semibold underline">undo the join</Link> first, then close the claim.</p>
      )}
      {trusted && !c.recused && (
        <details className="rounded-[12px] border border-line">
          <summary className="flex min-h-12 cursor-pointer items-center px-3.5 font-semibold">Close this claim (trusted auditors)</summary>
          <div className="border-t border-line p-3.5">
            <ActionForm action={decideAction} hidden={{ claim: c.id }} submit="Close claim" variant="secondary">
              <Field label="Decision" htmlFor={`d-${c.id}`}>
                <Select id={`d-${c.id}`} name="outcome" defaultValue="">
                  <option value="" disabled>Pick one</option>
                  <option value="corrected">Correct the record</option>
                  <option value="upheld">The record stands</option>
                  <option value="rejected">Not enough proof to change it</option>
                </Select>
              </Field>
              <Field label="Reason (shown on the record)" htmlFor={`dr-${c.id}`}>
                <TextArea id={`dr-${c.id}`} name="reason" maxLength={280} required />
              </Field>
            </ActionForm>
          </div>
        </details>
      )}
    </article>
  );
}
