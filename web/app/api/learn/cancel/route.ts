import { NextResponse } from "next/server";
import { safeOrigin } from "@/lib/billing/core";
import { stripe, stripeReady } from "@/lib/billing/stripe";
import { isId, safeLearnPath, withParam } from "@/lib/learn-pay";
import { getMe } from "@/lib/supabase/server";
import { supabaseService } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

// POST (form) creator=<user id>, back -> cancels the signed-in member's membership with that creator (Stripe subscription
// deleted right away, then the database row marked canceled). Only the member's own membership is looked up: the member id comes
// from the sign-in, never from the form.
export async function POST(req: Request) {
  const origin = safeOrigin(req.url, process.env.APP_ORIGIN);
  const form = await req.formData().catch(() => null);
  const back = safeLearnPath(form?.get("back"));
  const done = (q: [string, string]) => NextResponse.redirect(new URL(withParam(back, ...q), origin), 303);
  const me = await getMe();
  if (!me) return NextResponse.redirect(new URL("/login", origin), 303);
  const creator = String(form?.get("creator") ?? "");
  if (!isId(creator)) return done(["problem", "gone"]);
  const svc = supabaseService();
  if (!svc || !stripeReady()) return done(["problem", "off"]);
  const found = await svc.rpc("svc_learn_membership_for", { p_member: me.userId, p_creator: creator });
  const m = (Array.isArray(found.data) ? found.data[0] : found.data) as { id: string; stripe_subscription_id: string | null } | null;
  if (found.error) return done(["problem", "failed"]);
  if (!m?.stripe_subscription_id) return done(["problem", "nomember"]);
  try {
    try {
      await stripe("DELETE", `/subscriptions/${m.stripe_subscription_id}`);
    } catch (e) {
      // Already gone on Stripe's side (404): still mark ours canceled.
      if ((e as { status?: number }).status !== 404) throw e;
    }
    const res = await svc.rpc("svc_learn_membership_status", { p_subscription: m.stripe_subscription_id, p_status: "canceled", p_period_end: null });
    if (res.error) throw new Error(res.error.message);
    return done(["left", "1"]);
  } catch (e) {
    console.error("learn.cancel", e instanceof Error ? e.message : e);
    return done(["problem", "failed"]);
  }
}
