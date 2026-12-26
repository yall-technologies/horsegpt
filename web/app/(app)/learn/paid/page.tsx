import type { Metadata } from "next";
import { getMe } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { applyLearnSession, stripe, stripeReady } from "@features/plans-billing/server";
import { outcomeWords, safeLearnPath, type LearnSession } from "@features/plans-billing";
import { courseHref } from "@/lib/learn-core";
import { ButtonLink, Card, Icon } from "@core/ui";

export const metadata: Metadata = { title: "Payment" };
export const dynamic = "force-dynamic";

// Where Stripe Checkout sends the buyer. It asks Stripe (server to server) whether the session was paid and records it, so it works
// on preview builds where the webhook does not point. The webhook records the same thing; both are safe to run twice.
export default async function PaidPage({ searchParams }: { searchParams: Promise<{ session_id?: string; back?: string }> }) {
  const sp = await searchParams;
  const me = await getMe();
  const id = String(sp.session_id ?? "");
  let done = false;
  let text = "We couldn't check this payment. If you were charged, it will show up here in a few minutes. Reload this page to check again.";
  let href = safeLearnPath(sp.back);
  let what = href.startsWith("/learn") ? "Back to Learn" : "Go back";
  const svc = supabaseService();
  if (me && /^cs_test_[A-Za-z0-9]{6,200}$/.test(id) && svc && stripeReady()) {
    try {
      const session = await stripe<LearnSession>("GET", `/checkout/sessions/${id}`, { expand: ["subscription"] });
      const r = await applyLearnSession(svc, { ...session, id }, me.userId);
      if (r.verdict.ok) {
        const o = outcomeWords(r.result);
        done = o.done;
        text = o.text;
        if (o.done && r.verdict.kind === "purchase") {
          const p = await svc.from("learn_purchases").select("item_kind,item_id").eq("id", r.verdict.purchaseId).eq("buyer_id", me.userId).maybeSingle();
          if (p.data?.item_kind === "course") {
            const c = await svc.from("learn_courses").select("slug").eq("id", p.data.item_id).maybeSingle();
            if (c.data?.slug) { href = courseHref(c.data.slug as string); what = "Open the course"; }
          } else if (p.data?.item_kind === "video") {
            href = `/learn/videos/${p.data.item_id}`; what = "Watch the video";
          }
        } else if (o.done) what = href.startsWith("/learn") ? "Start learning" : "Open it";
      } else if (r.verdict.reason === "not_paid") {
        text = "This payment didn't go through, so you were not charged. You can try again.";
      } else if (r.verdict.reason === "not_yours") {
        text = "That payment belongs to a different account. Sign in with the account that paid.";
      } else text = "We couldn't match this payment. If you were charged, ask for a refund.";
    } catch (e) {
      console.error("learn.paid", e instanceof Error ? e.message : e);
    }
  }
  return (
    <div className="mx-auto grid max-w-[560px] gap-4">
      <Card className="grid justify-items-start gap-3">
        <h1 className="flex items-center gap-2">{done ? <Icon name="check" className="text-ok" /> : <Icon name="alert" className="text-error" />}{done ? "You're in" : "Payment not finished"}</h1>
        <p className="long-text">{text}</p>
        {process.env.STRIPE_MODE === "test" && <p className="text-[14.5px] text-muted">Test mode: no real card was charged.</p>}
        <ButtonLink href={href} variant="primary" className="w-full sm:w-auto">{what}</ButtonLink>
      </Card>
    </div>
  );
}
