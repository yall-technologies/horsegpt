import { NextResponse } from "next/server";
import { openSellerCheckout, saleTakesCards, stripe, stripeReady } from "@features/plans-billing/server";
import { safeOrigin, isId, learnUrls, problemCode, purchaseCheckoutParams, safeLearnPath, withParam } from "@features/plans-billing";
import { getMe, supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";

export const dynamic = "force-dynamic";

// POST (form) kind=course|video, id, back -> 303 to a Stripe Checkout page (TEST MODE) for one paid Learn item.
// learn_purchase_start runs with the member's own sign-in (it checks the price, the block list and the rate limit) and makes a pending
// purchase. The paid state is recorded by /learn/paid (return page) or the Stripe webhook, never by this route.
export async function POST(req: Request) {
  const origin = safeOrigin(req.url, process.env.APP_ORIGIN);
  const form = await req.formData().catch(() => null);
  const back = safeLearnPath(form?.get("back"));
  const problem = (code: string) => NextResponse.redirect(new URL(withParam(back, "problem", code), origin), 303);
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const kind = String(form?.get("kind") ?? "");
  const id = String(form?.get("id") ?? "");
  if ((kind !== "course" && kind !== "video") || !isId(id)) return problem("gone");
  const svc = supabaseService();
  if (!svc || !stripeReady()) return problem("off");
  if (!(await saleTakesCards(kind, id))) return problem("nocards");
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("learn_purchase_start", { p_kind: kind, p_id: id });
  const row = (Array.isArray(data) ? data[0] : data) as { purchase_id: string; amount_cents: number; item_title: string; creator_name: string } | null;
  if (error || !row) return problem(problemCode(error?.message));
  const page = (purchaseId: string) => purchaseCheckoutParams(
    { purchaseId, buyerId: me.userId, title: row.item_title, creatorName: row.creator_name, amountCents: row.amount_cents },
    learnUrls(origin, back),
  );
  // While seller sign-up is on, the creator's own Stripe account is paid. Off, the sale goes on below as always.
  const toSeller = await openSellerCheckout({ kind, sale: row.purchase_id, buyer: me.userId, page });
  if (toSeller) return "url" in toSeller ? NextResponse.redirect(toSeller.url, 303) : problem(toSeller.problem === "no_cards" ? "nocards" : "failed");
  try {
    const session = await stripe<{ id: string; url: string | null }>("POST", "/checkout/sessions", page(row.purchase_id), `hg-learn-buy-${row.purchase_id}`);
    if (!session.url) return problem("failed");
    const rec = await svc.rpc("svc_learn_session_created", { p_kind: "purchase", p_id: row.purchase_id, p_session: session.id });
    if (rec.error) console.error("learn.buy session record", rec.error.message);
    return NextResponse.redirect(session.url, 303);
  } catch (e) {
    console.error("learn.buy", e instanceof Error ? e.message : e);
    return problem("failed");
  }
}
