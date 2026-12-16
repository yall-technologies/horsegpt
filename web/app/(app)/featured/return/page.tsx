import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { confirmPlacement, getPlacement } from "@/lib/data/featured";
import { featuredLeft, sessionPaysFor, stripeTestKey } from "@/lib/featured";

export const metadata: Metadata = { title: "Payment" };

// Back from Stripe: read the session from Stripe (test mode), and only then mark the placement paid.
export default async function FeaturedReturn({ searchParams }: { searchParams: Promise<{ p?: string; session_id?: string }> }) {
  const sp = await searchParams;
  const key = stripeTestKey();
  const placement = sp.p ? await getPlacement(sp.p) : null;
  const session = sp.session_id ?? "";
  let outcome: "paid" | "unpaid" | "error" | "off" | "none" = "none";
  let until: string | null = placement?.status === "paid" ? placement.featured_until : null;
  if (!key) outcome = "off";
  else if (!placement || !/^cs_test_[A-Za-z0-9]{6,200}$/.test(session)) outcome = "none";
  else if (placement.status === "paid") outcome = "paid";
  else {
    try {
      const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(session)}`, {
        headers: { Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(15000),
      });
      const s = res.ok ? await res.json() : null;
      if (sessionPaysFor(s, placement.id, placement.amount_cents)) {
        const c = await confirmPlacement(placement.id, session);
        outcome = c.ok ? "paid" : "error";
        until = c.ok ? c.id : null;
      } else outcome = "unpaid";
    } catch { outcome = "error"; }
  }
  return (
    <>
      <PageHeader title="Featured listing" />
      {outcome === "paid" ? (
        <EmptyState icon="check" title="Paid. Your listing is featured." body={`${placement?.title ?? "Your listing"} now shows first with a Featured badge.${until ? ` ${featuredLeft(until)}.` : ""}`}
          action={{ label: "See the for-sale list", href: "/featured" }} />
      ) : outcome === "unpaid" ? (
        <EmptyState icon="clock" title="Not paid yet" body="Stripe hasn't confirmed this payment. If you finished paying, reload this page in a minute. Nothing else is needed." action={{ label: "Back to for sale", href: "/featured" }} />
      ) : outcome === "off" ? (
        <EmptyState icon="lock" title="Payments aren't switched on yet" body="Nothing was charged." action={{ label: "Back to for sale", href: "/featured" }} />
      ) : outcome === "error" ? (
        <div className="grid gap-3"><ErrorState title="We couldn't check the payment." body="It may be a weak signal. Reload this page to try again. You won't be charged twice." /><ButtonLink href="/featured">Back to for sale</ButtonLink></div>
      ) : (
        <EmptyState icon="alert" title="We couldn't find that payment" body="Open For sale to see your payments." action={{ label: "Back to for sale", href: "/featured" }} />
      )}
    </>
  );
}
