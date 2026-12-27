import { NextResponse } from "next/server";
import { openSellerCheckout, saleTakesCards, stripe, stripeReady } from "@features/plans-billing/server";
import { safeOrigin, isId, learnUrls, membershipCheckoutParams, problemCode, safeLearnPath, withParam } from "@features/plans-billing";
import { getMe, supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";

export const dynamic = "force-dynamic";

// POST (form) creator=<user id>, back -> 303 to a Stripe Checkout page (TEST MODE) for that creator's monthly membership.
// Same shape as /api/learn/buy: learn_membership_start with the member's sign-in, then a subscription Checkout. The membership
// turns active when /learn/paid or the webhook records the first paid invoice.
export async function POST(req: Request) {
  const origin = safeOrigin(req.url, process.env.APP_ORIGIN);
  const form = await req.formData().catch(() => null);
  const back = safeLearnPath(form?.get("back"));
  const problem = (code: string) => NextResponse.redirect(new URL(withParam(back, "problem", code), origin), 303);
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const creator = String(form?.get("creator") ?? "");
  if (!isId(creator)) return problem("gone");
  const svc = supabaseService();
  if (!svc || !stripeReady()) return problem("off");
  if (!(await saleTakesCards("creator", creator))) return problem("nocards");
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("learn_membership_start", { p_creator: creator });
  const row = (Array.isArray(data) ? data[0] : data) as { membership_id: string; monthly_cents: number; creator_name: string } | null;
  if (error || !row) return problem(problemCode(error?.message));
  const page = (membershipId: string) => membershipCheckoutParams(
    { membershipId, memberId: me.userId, creatorId: creator, creatorName: row.creator_name, monthlyCents: row.monthly_cents },
    learnUrls(origin, back),
  );
  // While seller sign-up is on, each month pays the creator's own Stripe account. Off, the sale goes on below as always.
  const toSeller = await openSellerCheckout({ kind: "membership", sale: row.membership_id, buyer: me.userId, page });
  if (toSeller) return "url" in toSeller ? NextResponse.redirect(toSeller.url, 303) : problem(toSeller.problem === "no_cards" ? "nocards" : "failed");
  try {
    const session = await stripe<{ id: string; url: string | null }>("POST", "/checkout/sessions", page(row.membership_id), `hg-learn-join-${row.membership_id}`);
    if (!session.url) return problem("failed");
    const rec = await svc.rpc("svc_learn_session_created", { p_kind: "membership", p_id: row.membership_id, p_session: session.id });
    if (rec.error) console.error("learn.join session record", rec.error.message);
    return NextResponse.redirect(session.url, 303);
  } catch (e) {
    console.error("learn.join", e instanceof Error ? e.message : e);
    return problem("failed");
  }
}
