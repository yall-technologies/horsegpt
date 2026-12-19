import type { Metadata } from "next";
import Link from "next/link";
import { APPEAL_DAYS, CLAIM_FIELDS, CLAIM_STATUS, REASON_MAX, canAppeal, isOpenClaim } from "@/lib/community-core";
import { getClaim } from "@/lib/data/community";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Field, TextArea } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { ClaimTracker } from "@/components/community/claim-tracker";
import { EvidenceList } from "@/components/community/evidence-list";
import { appealAction } from "../actions/appeal-action";
import { withdrawAction } from "../actions/withdraw-action";

export const claimMetadata: Metadata = { title: "Claim" };

const when = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const EVENT_WORDS: Record<string, string> = {
  filed: "Claim filed", question: "Sent as a question to whoever added it", in_review: "Reviewers started checking", vote: "A reviewer voted",
  producer_reply: "The producer replied", decided: "Decided", appealed: "Appeal filed", withdrawn: "Withdrawn",
};

// One claim: what was reported, the proof, the progress so far, and Withdraw or Appeal when they apply.
export async function ClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await getClaim(id);
  if (r.state === "error") return <div className="mt-4"><ErrorState title="This claim didn't load" body="Nothing is lost. Try again in a minute." /></div>;
  if (!r.claim) return <EmptyState className="mt-4" icon="flag" title="Claim not found" body="It may have been withdrawn, or the link is wrong." action={{ label: "See my claims", href: "/claims" }} />;
  const c = r.claim;
  const field = CLAIM_FIELDS.find((f) => f.key === c.field)?.label ?? c.field;
  const appealOpen = canAppeal(c.status, c.decided_at, c.appealed);
  return (
    <div className="mx-auto grid max-w-[760px] gap-5">
      <p><Link href="/claims" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />My claims</Link></p>
      <PageHeader title={`${field} claim`} sub={<span className="long-text">{c.target_label}</span>} />
      <Card className="grid gap-4">
        <div className="flex flex-wrap items-center gap-2"><Badge tone={CLAIM_STATUS[c.status].tone}>{CLAIM_STATUS[c.status].label}</Badge></div>
        <ClaimTracker status={c.status} expectedBy={c.expected_by} />
        <dl className="grid gap-3 md:grid-cols-2">
          <div className="rounded-[12px] border border-line px-3.5 py-3"><dt className="text-[14px] text-muted">The record shows</dt><dd className="text-[18px] font-semibold num">{c.current_value ?? "Not listed"}</dd></div>
          <div className="rounded-[12px] border border-line px-3.5 py-3"><dt className="text-[14px] text-muted">You said it should be</dt><dd className="text-[18px] font-semibold num">{c.proposed_value}</dd></div>
        </dl>
        {c.reason && <p><span className="font-semibold">Why: </span>{c.reason}</p>}
        {(c.status === "in_review" || c.status === "appealed") && (
          <p className="text-[15.5px] num">Votes so far: {c.votes_agree} agree, {c.votes_disagree} disagree, {c.votes_cant_tell} can&apos;t tell. A decision needs at least 3 votes from 2 different places and a two-thirds majority; otherwise staff decide.</p>
        )}
        {c.decision_reason && <p className="rounded-[12px] bg-side px-3.5 py-3"><span className="font-semibold">Decision: </span>{c.decision_reason}</p>}
      </Card>

      <section aria-labelledby="proof-h" className="grid gap-2">
        <h2 id="proof-h">Proof</h2>
        <EvidenceList evidence={c.evidence} link={c.link} />
      </section>

      {r.events.length > 0 && (
        <section aria-labelledby="hist-h" className="grid gap-2">
          <h2 id="hist-h">History</h2>
          <ol className="grid gap-2 border-l-2 border-line pl-4">
            {r.events.map((e, i) => (
              <li key={i}>
                <p className="font-semibold">{EVENT_WORDS[e.kind] ?? e.kind}{e.by_label ? ` · ${e.by_label}` : ""}</p>
                <p className="text-[15px] text-muted">{when(e.at)}{e.note ? ` · ${e.note}` : ""}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {isOpenClaim(c.status) && c.status !== "appealed" && (
        <Card tone="cream" className="grid gap-2">
          <h2>Changed your mind?</h2>
          <p className="text-[15.5px]">Withdrawing closes the claim. It doesn&apos;t count against you.</p>
          <ActionForm action={withdrawAction} hidden={{ claim: c.id }} submit="Withdraw claim" variant="secondary" />
        </Card>
      )}
      {appealOpen && (
        <Card className="grid gap-2">
          <h2>Appeal this decision</h2>
          <p className="text-[15.5px]">One appeal, within {APPEAL_DAYS} days of the decision, for a missed step or new proof. A different reviewer handles it.</p>
          <ActionForm action={appealAction} hidden={{ claim: c.id }} submit="Send appeal">
            <Field label="What was missed, or what's new" htmlFor="appeal-r">
              <TextArea id="appeal-r" name="reason" maxLength={REASON_MAX} required />
            </Field>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
