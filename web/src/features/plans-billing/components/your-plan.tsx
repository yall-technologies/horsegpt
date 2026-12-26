"use client";
import { useState } from "react";
import { Button, ButtonLink } from "@core/ui";
import { openBillingPortal } from "../services/open-billing-portal";
import { RenewalButton } from "./renewal-button";
import type { Interval } from "../domain/plan-catalog";

export type PaidInfo = {
  name: string;
  /** "subscription" = they pay (Manage billing works). "seat" = a Business seat someone else pays for. */
  source: "subscription" | "seat";
  interval: Interval | null;
  renews: string | null;
  cancelAtPeriodEnd: boolean;
  /** The day a free trial ends, while it is still running. */
  trialEnds?: string | null;
  /** A payment failed; the plan stays on until this day. */
  graceUntil?: string | null;
  /** A Business plan: the person who pays can give out seats. */
  team?: boolean;
};

/** The plan a member already has: when it renews, and every way to change or stop it. */
export function YourPlan({ paid }: { paid: PaidInfo }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function manage() {
    setError(null);
    setBusy(true);
    try {
      const r = await openBillingPortal();
      if (!r.ok) setError(r.error);
    } catch {
      setError("Could not open billing. Check your signal and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-labelledby="billing-h" className="grid gap-3 rounded-[16px] border border-line bg-side p-4 md:p-5">
      <h2 id="billing-h" className="text-[19px]">Your plan: {paid.name}</h2>
      {paid.source === "seat" ? (
        <p>You have a Business seat. The person who pays for your team manages billing.</p>
      ) : (
        <>
          {paid.graceUntil && <p role="alert" className="error-box">Your last payment didn&rsquo;t go through. Change your card by {paid.graceUntil} to keep your plan.</p>}
          {paid.trialEnds && <p className="font-semibold">{paid.cancelAtPeriodEnd ? `Your free trial ends on ${paid.trialEnds}. You won't be charged.` : `Your free trial ends on ${paid.trialEnds}. Your card is charged then unless you cancel first.`}</p>}
          <p className="long-text">
            {paid.interval ? `Billed ${paid.interval === "year" ? "yearly" : "monthly"}. ` : ""}
            {paid.renews ? (paid.cancelAtPeriodEnd ? `Ends on ${paid.renews}; it won't renew.` : `Renews on ${paid.renews} until you cancel.`) : ""}
          </p>
          <p className="text-[15px] text-muted">Change your card, get receipts, switch plans or change seats on Stripe&rsquo;s billing page.</p>
          {error && <p role="alert" className="error-box">{error}</p>}
          <div className="flex flex-wrap items-start gap-2">
            <Button variant="primary" icon="settings" onClick={manage} disabled={busy} className="w-full sm:w-auto">
              {busy ? "Opening billing…" : "Manage billing"}
            </Button>
            {paid.team && <ButtonLink href="/plans/team" icon="profiles" className="w-full sm:w-auto">Your team&rsquo;s seats</ButtonLink>}
          </div>
          <RenewalButton ending={paid.cancelAtPeriodEnd} until={paid.renews} />
        </>
      )}
    </section>
  );
}
