import { Badge } from "@core/ui/badge";
import { addDays, longDate } from "@/lib/care-dates";
import { dollars } from "../domain/dollars";
import { CLAIM_STATUS, POLICY_KINDS, type Policy } from "../domain/policy";
import type { HorseChoice } from "../domain/book";
import { ClaimSheet, PolicySheet } from "./insurance-forms";
import { ActButton } from "./act-button";
import { claimDropAction } from "../actions/claim-drop-action";
import { policyDropAction } from "../actions/policy-drop-action";

export function PolicyCard({ policy, horse, horses, barnId, today, soonDays }: {
  policy: Policy; horse: string | null; horses: HorseChoice[]; barnId: string | null; today: string; soonDays: number;
}) {
  const { claims, ...values } = policy;
  const name = policy.company || POLICY_KINDS[policy.kind];
  const ended = policy.ends !== null && policy.ends < today;
  const soon = !ended && policy.ends !== null && policy.ends <= addDays(today, soonDays);
  const fact = (label: string, value: React.ReactNode) => (value ? <div className="flex flex-wrap gap-x-2"><dt className="text-muted">{label}</dt><dd className="long-text font-semibold">{value}</dd></div> : null);
  const amount = (cents: number | null) => (cents === null ? null : <span className="num">{dollars(cents)}</span>);
  return (
    <li className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="long-text min-w-0 text-[19px]">{policy.company ? <span data-no-translate>{policy.company}</span> : name}</h2>
        {policy.company && <Badge>{POLICY_KINDS[policy.kind]}</Badge>}
        {soon && <Badge tone="warn">Ends soon</Badge>}
        {ended && <Badge tone="danger">Ended</Badge>}
      </div>
      {policy.claimPhone && (
        <p><a href={`tel:${policy.claimPhone.replace(/[^\d+]/g, "")}`} className="inline-flex min-h-12 items-center gap-2 rounded-[12px] border-[1.5px] border-line px-4 font-semibold no-underline"><span>Call the claim line</span> <span className="num">{policy.claimPhone}</span></a></p>
      )}
      <dl className="grid gap-1 sm:grid-cols-2">
        {fact("Ends", policy.ends && longDate(policy.ends))}
        {fact("Starts", policy.starts && longDate(policy.starts))}
        {fact("Horse", horse && <span data-no-translate>{horse}</span>)}
        {fact("Covers up to", amount(policy.coversCents))}
        {fact("Deductible", amount(policy.deductibleCents))}
        {fact("Premium", amount(policy.premiumCents))}
        {fact("Policy number", policy.number && <span data-no-translate>{policy.number}</span>)}
        {fact("Agent", policy.agent && <span data-no-translate>{policy.agent}</span>)}
      </dl>
      {policy.notes && <p className="long-text whitespace-pre-line text-muted" data-no-translate>{policy.notes}</p>}
      <div className="grid gap-2">
        <h3 className="text-[16px]">Claims</h3>
        {claims.length === 0 ? <p className="text-muted">No claims written down.</p> : (
          <ul className="grid gap-2">
            {claims.map((c) => (
              <li key={c.id} className="grid gap-2 rounded-[12px] border border-line px-3 py-2">
                <p className="flex flex-wrap items-center gap-2"><span className="num text-muted">{longDate(c.day)}</span><Badge tone={c.status === "paid" ? "ok" : c.status === "denied" ? "danger" : "neutral"}>{CLAIM_STATUS[c.status]}</Badge></p>
                <p className="long-text" data-no-translate>{c.what}</p>
                <p className="flex flex-wrap gap-x-4 text-[14.5px]">
                  {c.askedCents !== null && <span><span>Claimed</span> <span className="num">{dollars(c.askedCents)}</span></span>}
                  {c.paidCents !== null && <span><span>They paid</span> <span className="num">{dollars(c.paidCents)}</span></span>}
                </p>
                <div className="flex flex-wrap items-start gap-2">
                  <ClaimSheet policyId={policy.id} claim={c} today={today} about={`${name} ${longDate(c.day)}`} />
                  <ActButton action={claimDropAction} fields={{ id: c.id }} label="Remove claim" sure="Tap again to remove" about={`${name} ${longDate(c.day)}`} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-wrap items-start gap-2 border-t border-line pt-3">
        <ClaimSheet policyId={policy.id} today={today} about={name} />
        <PolicySheet policy={values} barnId={barnId} horses={horses} about={name} />
        <ActButton action={policyDropAction} fields={{ id: policy.id }} label="Remove policy" sure="Tap again to remove it and its claims" about={name} />
      </div>
    </li>
  );
}
