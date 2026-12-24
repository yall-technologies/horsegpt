"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { Badge, Button, Icon, cx } from "@core/ui";
import { startCheckout } from "../services/start-checkout";
import { openBillingPortal } from "../services/open-billing-portal";
import {
  checkoutGate, consentText, orderTotalCents, parseSeats, priceFor, MAX_SEATS,
  type CatalogPlan, type Interval, type PlanSlug,
} from "../domain/plan-catalog";
import { yearlySavingPercent } from "../domain/yearly-saving";
import { usd } from "@core/plans/replaces";

export type PaidInfo = {
  name: string;
  /** "subscription" = they pay (Manage billing works). "seat" = a Business seat someone else pays for. */
  source: "subscription" | "seat";
  interval: Interval | null;
  renews: string | null;
  cancelAtPeriodEnd: boolean;
};

const per = (i: Interval) => (i === "year" ? "a year" : "a month");

// One picker for phone and laptop: pick monthly or yearly, pick a plan, tick the renewal box, then go to
// Stripe's own checkout page (TEST MODE). Members who already pay get "Manage billing" (Stripe's portal).
type PickerProps = {
  plans: CatalogPlan[]; current: PlanSlug; paid: PaidInfo | null; checkout: "done" | "cancelled" | null;
  // Admin flag pause_paid_signups: no "Continue to payment" button (the database refuses checkout too).
  paused?: boolean;
  // Admin switch yearly_plan_first: which prices show first to someone who does not pay yet.
  yearlyFirst?: boolean;
};

export function PlanPicker(props: PickerProps) {
  const [first, ...rest] = props.plans;
  if (!first) return <p role="alert" data-testid="plans-unavailable" className="rounded-[12px] border border-line px-3 py-2 text-[15px]">Plans can&rsquo;t load right now. Nothing has changed on your account; try again in a minute.</p>;
  return <Picker {...props} plans={[first, ...rest]} />;
}

function Picker({ plans, current, paid, checkout, paused = false, yearlyFirst = false }: Omit<PickerProps, "plans"> & { plans: [CatalogPlan, ...CatalogPlan[]] }) {
  const [interval, setPayInterval] = useState<Interval>(paid?.interval ?? (yearlyFirst ? "year" : "month"));
  const firstPaid = plans.find((p) => p.recommended && p.slug !== current) ?? plans.find((p) => p.slug !== "free" && p.slug !== current) ?? plans[0];
  const [pick, setPick] = useState<PlanSlug>(paid ? current : firstPaid.slug);
  const [seats, setSeats] = useState("1");
  const [consent, setConsent] = useState(false);
  const [fieldErr, setFieldErr] = useState<{ field: "plan" | "seats" | "consent"; error: string } | null>(null);
  const [serverErr, setServerErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [portalErr, setPortalErr] = useState<string | null>(null);
  const [portalBusy, setPortalBusy] = useState(false);
  const consentRef = useRef<HTMLInputElement>(null);
  const seatsRef = useRef<HTMLInputElement>(null);

  const picked = plans.find((p) => p.slug === pick) ?? plans[0];
  const price = priceFor(picked, interval);
  const seatCount = picked.slug === "business" ? parseSeats(seats) : 1;
  const terms = consentText(interval);
  const saving = yearlySavingPercent(plans);

  async function goCheckout() {
    setServerErr(null);
    const gate = checkoutGate({ plan: picked.slug, interval, seats, consent, price, current });
    if (!gate.ok) {
      setFieldErr(gate);
      (gate.field === "consent" ? consentRef : gate.field === "seats" ? seatsRef : consentRef).current?.focus();
      return;
    }
    setFieldErr(null);
    setBusy(true);
    try {
      const r = await startCheckout({ plan: gate.plan, interval: gate.interval, seats: gate.seats, consentText: terms });
      if (!r.ok) setServerErr(r.error);
    } catch {
      setServerErr("Checkout could not start. Check your signal and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function manage() {
    setPortalErr(null);
    setPortalBusy(true);
    try {
      const r = await openBillingPortal();
      if (!r.ok) setPortalErr(r.error);
    } catch {
      setPortalErr("Could not open billing. Check your signal and try again.");
    } finally {
      setPortalBusy(false);
    }
  }

  const priceText = (p: CatalogPlan) => {
    const c = priceFor(p, interval);
    if (c == null) return { big: "Not set", small: "price to be set" };
    if (c === 0) return { big: "$0", small: "always" };
    return { big: usd(c), small: p.perSeat ? `a seat ${per(interval)}` : per(interval) };
  };

  return (
    <div className="grid gap-6">
      {checkout === "done" && (
        <p role="status" className="notice flex items-start gap-2 font-semibold"><Icon name="check" className="mt-0.5 text-ok" />
          Thanks. Your plan changes as soon as Stripe confirms the payment, usually within a minute. Reload this page to see it.</p>
      )}
      {checkout === "cancelled" && (
        <p role="status" className="notice flex items-start gap-2 font-semibold"><Icon name="alert" className="mt-0.5 text-gold-ink" />
          Checkout was cancelled. Nothing was charged.</p>
      )}

      {paid && (
        <section aria-labelledby="billing-h" className="grid gap-3 rounded-[16px] border border-line bg-side p-4 md:p-5">
          <h2 id="billing-h" className="text-[19px]">Your plan: {paid.name}</h2>
          {paid.source === "seat" ? (
            <p>You have a Business seat. The person who pays for your team manages billing.</p>
          ) : (
            <>
              <p className="long-text">
                {paid.interval ? `Billed ${paid.interval === "year" ? "yearly" : "monthly"}. ` : ""}
                {paid.renews ? (paid.cancelAtPeriodEnd ? `Ends on ${paid.renews}; it won't renew.` : `Renews on ${paid.renews} until you cancel.`) : ""}
              </p>
              <p className="text-[15px] text-muted">Change your card, get receipts, switch plans, change seats or cancel on Stripe&rsquo;s billing page.</p>
              {portalErr && <p role="alert" className="error-box">{portalErr}</p>}
              <Button variant="primary" icon="settings" onClick={manage} disabled={portalBusy} className="w-full sm:w-auto sm:justify-self-start">
                {portalBusy ? "Opening billing…" : "Manage billing"}
              </Button>
            </>
          )}
        </section>
      )}

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-[17px] font-bold">How do you want to pay?</legend>
        <div className="grid grid-cols-2 gap-2 sm:max-w-md">
          {(["year", "month"] as const).map((i) => (
            <label key={i} className={cx(
              "flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-[12px] border-[1.5px] px-3 text-center font-semibold md:min-h-12",
              "has-[input:focus-visible]:outline-[3px] has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-teal",
              interval === i ? "border-teal bg-teal text-white" : "border-line bg-card text-ink hover:bg-soft")}>
              <input type="radio" name="interval" value={i} checked={interval === i} onChange={() => { setPayInterval(i); setConsent(false); }} className="sr-only" />
              <span>{i === "month" ? "Monthly" : "Yearly"}</span>
              {i === "year" && saving > 0 && <Badge tone="gold">Save {saving}%</Badge>}
            </label>
          ))}
        </div>
        {saving > 0 && <p className="text-[15px] text-muted">Yearly is one payment for 12 months and saves {saving}% against paying each month.</p>}
      </fieldset>

      <fieldset className="grid gap-3">
        <legend className="mb-2 text-[17px] font-bold">Pick a plan</legend>
        <div className="grid gap-3 md:grid-cols-3">
          {plans.map((p) => {
            const on = p.slug === pick;
            const t = priceText(p);
            return (
              <label key={p.slug} data-plan={p.slug} className={cx(
                "grid cursor-pointer content-start gap-3 rounded-[16px] border p-4 md:p-5",
                "has-[input:focus-visible]:outline-[3px] has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-teal",
                on ? "border-2 border-teal bg-teal-soft" : "border-line bg-card hover:bg-soft")}>
                <input type="radio" name="plan" value={p.slug} checked={on} onChange={() => { setPick(p.slug); setFieldErr(null); setServerErr(null); }} className="sr-only" />
                <span className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2 text-[19px] font-bold">{p.name}
                      {p.recommended && <Badge tone="gold">Recommended</Badge>}
                      {p.slug === current && <Badge tone="teal">Your plan</Badge>}
                    </span>
                    <span className="mt-0.5 block text-[15px] text-muted">{p.tagline}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[24px] font-bold tabular-nums md:text-[28px]">{t.big}</span>
                    <span className="block text-[14.5px] text-muted">{t.small}</span>
                  </span>
                </span>
                <ul className={cx("gap-2 text-[15.5px]", on ? "grid" : "hidden md:grid")}>
                  {p.features.map((f) => <li key={f} className="flex gap-2.5"><Icon name="check" size={18} className="mt-0.5 shrink-0 text-teal" />{f}</li>)}
                </ul>
                {on && <span className="sr-only">Selected</span>}
              </label>
            );
          })}
        </div>
      </fieldset>

      <section aria-labelledby="checkout-h" className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5" id="checkout">
        <h2 id="checkout-h" className="text-[19px]">{picked.slug === "free" ? "Free" : `Your order: ${picked.name}, ${interval === "year" ? "yearly" : "monthly"}`}</h2>

        {picked.slug === "free" ? (
          <p>{current === "free" ? "You're on Free. It needs no card." : paid ? "Free needs no card. To move to Free, cancel your paid plan in Manage billing; it ends at the end of the time you paid for." : "Free needs no card. Your current plan was given to you by HorseGPT, so there is nothing to cancel or pay."}</p>
        ) : paid ? (
          <p>{paid.source === "seat" ? "Ask the person who pays for your team to change plans." : "You already pay for a plan. To switch plans or change seats, use Manage billing above. Stripe works out the difference."}</p>
        ) : paused ? (
          <p role="status" data-testid="paid-signups-paused">New paid plans are paused for now. Plans people already pay for keep working. Check back soon.</p>
        ) : price == null ? (
          <p role="alert" className="error-box">This plan&rsquo;s price isn&rsquo;t set yet, so it can&rsquo;t be bought today.</p>
        ) : (
          <>
            {picked.slug === "business" && (
              <div className="field max-w-xs">
                <label htmlFor="seats">Number of seats</label>
                <input id="seats" ref={seatsRef} inputMode="numeric" pattern="[0-9]*" value={seats}
                  onChange={(e) => { setSeats(e.target.value); if (fieldErr?.field === "seats") setFieldErr(null); }}
                  className="input min-h-14 text-[17px] tabular-nums md:min-h-12 md:text-base"
                  aria-invalid={fieldErr?.field === "seats" || undefined} aria-describedby={cx("seats-hint", fieldErr?.field === "seats" && "seats-err")} />
                <span className="hint" id="seats-hint">One seat for each person on your team, 1 to {MAX_SEATS}. You can change it later.</span>
                {fieldErr?.field === "seats" && <span id="seats-err" className="font-semibold text-error">{fieldErr.error}</span>}
              </div>
            )}

            <dl className="grid gap-1 text-[16px]">
              <div className="flex justify-between gap-3"><dt>{picked.name}{picked.perSeat ? ` (${usd(price, { cents: true })} a seat × ${seatCount ?? "?"})` : ""}</dt>
                <dd className="font-bold tabular-nums">{seatCount ? `${usd(orderTotalCents(price, seatCount), { cents: true })} ${per(interval)}` : "—"}</dd></div>
            </dl>
            <p className="-mt-3 text-[15px] text-muted">Tax, if any, is shown on Stripe&rsquo;s page before you pay.</p>

            <div className="grid gap-1">
              <label className="flex min-h-12 cursor-pointer items-start gap-3 text-[16px]">
                <input ref={consentRef} type="checkbox" checked={consent} onChange={(e) => { setConsent(e.target.checked); if (fieldErr?.field === "consent") setFieldErr(null); }}
                  className="mt-0.5 size-6 shrink-0 accent-teal" aria-invalid={fieldErr?.field === "consent" || undefined}
                  aria-describedby={fieldErr?.field === "consent" ? "consent-err" : undefined} />
                <span><span className="font-semibold">{terms}</span>
                  <span className="block text-[15px] text-muted">See <Link href="/legal/billing">Subscriptions, Billing and Refunds</Link> for renewal, refunds and price changes.</span></span>
              </label>
              {fieldErr?.field === "consent" && <p id="consent-err" className="font-semibold text-error">{fieldErr.error}</p>}
            </div>

            {fieldErr?.field === "plan" && <p role="alert" className="error-box">{fieldErr.error}</p>}
            {serverErr && <p role="alert" className="error-box">{serverErr}</p>}
            {fieldErr && fieldErr.field !== "plan" && <p role="alert" className="sr-only">{fieldErr.error}</p>}

            <Button variant="primary" icon="lock" onClick={goCheckout} disabled={busy} className="w-full sm:w-auto sm:justify-self-start">
              {busy ? "Opening Stripe…" : "Continue to payment"}
            </Button>
            <p className="text-[15px] text-muted">You pay on Stripe&rsquo;s secure page. HorseGPT never sees your card number.</p>
          </>
        )}
      </section>
    </div>
  );
}
