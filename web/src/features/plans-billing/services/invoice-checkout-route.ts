import "server-only";
import { NextResponse } from "next/server";
import { getMyBill, pageNames } from "@/lib/data/invoices";
import { balanceCents, barnCheckoutParams, isOpen } from "@/lib/invoices";
import { safeOrigin } from "../domain/billing-rules";
import { stripe } from "./stripe-request";
import { stripeReady } from "./stripe-ready";
import { getMe } from "@core/supabase/server";
import { rememberIdempotency } from "@core/idempotency";
import { readLiveFlag } from "@core/policy/live-flag";

// POST (form) invoice=<id> -> 303 to a Stripe Checkout page (TEST MODE) that pays one invoice made out to the signed-in member.
// The invoice is read with the member's own sign-in, so row-level security only lets them pay their own. It charges what is still
// owed (lines minus payments) and never an estimate. Lines come from invoice_lines;
// the session metadata says kind=barn_invoice and the invoice id, and the webhook (app/api/stripe/webhook) marks it paid after
// checking the amount. Test mode: the money goes to HorseGPT's own Stripe test account. Paying barn owners directly needs Stripe Connect.
const BARE_3_600_000 = 3_600_000;
export async function invoiceCheckoutRoute(req: Request) {
  const origin = safeOrigin(req.url, process.env.APP_ORIGIN);
  const back = (q: string) => NextResponse.redirect(new URL(`/money/bills?${q}`, origin), 303);
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  // The Admin switch, read here and not only on the page: off means no card page opens, whoever sends this.
  if (!(await readLiveFlag("money_card_pay"))) return back("problem=off");
  const id = String((await req.formData().catch(() => null))?.get("invoice") ?? "");
  const idem = req.headers.get("idempotency-key")?.trim() || `invoice-${me.userId}-${id}`;
  await rememberIdempotency(idem, "/api/billing/invoice-checkout", me.userId);
  const inv = await getMyBill(id);
  if (!inv) return back("problem=gone");
  if (inv.kind === "estimate") return back("problem=estimate");
  if (!isOpen(inv.status)) return back("problem=not_open");
  if (!stripeReady()) return back("problem=off");
  const names = await pageNames([inv.barnId]);
  const params = barnCheckoutParams(
    { id: inv.id, number: inv.number, kind: inv.kind, clientUserId: me.userId, barnName: names.get(inv.barnId) ?? "your barn", lines: inv.lines, paidCents: inv.paidCents },
    { success: `${origin}/money/bills?paid=${inv.id}`, cancel: `${origin}/money/bills?canceled=${inv.id}` },
  );
  if (!params) return back("problem=empty");
  try {
    const session = await stripe<{ id: string; url: string | null }>("POST", "/checkout/sessions", params, `hg-barn-invoice-${inv.id}-${balanceCents(inv)}-${Math.floor(Date.now() / BARE_3_600_000)}`);
    if (!session.url) return back("problem=failed");
    return NextResponse.redirect(session.url, 303);
  } catch (e) {
    console.error("billing.invoice-checkout", e instanceof Error ? e.message : e);
    return back("problem=failed");
  }
}
