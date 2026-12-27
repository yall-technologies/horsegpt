import "server-only";
import { NextResponse } from "next/server";
import { getMe, supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { liveText } from "@core/policy/live";
import { safeOrigin } from "../domain/billing-rules";
import { newSeller, sellerProblem, type StripeAccount } from "../domain/seller-state";
import { sellerAccount } from "./seller-account";
import { stripe } from "./stripe-request";
import { stripeReady } from "./stripe-ready";
import { syncSeller } from "./sync-seller";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const HOUR_MS = 3_600_000;

/** The account this person opened for the seller, opened at Stripe the first time. Two taps at once ask with one key and save one account. */
async function accountFor(row: string, by: string, svc: NonNullable<ReturnType<typeof supabaseService>>): Promise<string> {
  const saved = await sellerAccount(row, by);
  if (saved) return saved;
  const country = (await liveText("seller_country")).toUpperCase();
  // After staff let a seller start over, the key is a new one, or Stripe would answer with the account it closed.
  const opened = await svc.rpc("svc_seller_opened", { p_row: row });
  if (opened.error) throw new Error(opened.error.message);
  const idempotencyKey = `hg-seller-${row}-${by}-${opened.data}-${Math.floor(Date.now() / HOUR_MS)}`;
  const made = await stripe<StripeAccount>("POST", "/accounts", newSeller(row, by, country), idempotencyKey);
  const kept = await svc.rpc("svc_seller_save", { p_row: row, p_account: made.id, p_by: by });
  if (kept.error || !kept.data) throw new Error(kept.error?.message ?? "the account was not saved");
  return kept.data as string;
}

/**
 * POST (form, child=<id> when a parent does it) starts or goes on with the sign-up: 303 to Stripe's own page.
 * GET is where Stripe sends the person when a link has run out: a fresh link for a sign-up that was already started.
 */
export async function sellerOpenRoute(req: Request) {
  const again = req.method === "GET";
  const origin = safeOrigin(req.url, process.env.APP_ORIGIN);
  const given = again ? new URL(req.url).searchParams.get("child") : (await req.formData().catch(() => null))?.get("child");
  const child = typeof given === "string" && UUID.test(given) ? given : null;
  const who = child ? `child=${child}` : "";
  const back = (problem?: string) => NextResponse.redirect(new URL(`/pay/seller?${[who, problem && `problem=${problem}`].filter(Boolean).join("&")}`, origin), 303);
  const me = await getMe();
  if (!me) return NextResponse.redirect(new URL("/sign-in?next=/pay/seller", origin), 303);
  const svc = supabaseService();
  if (!stripeReady() || !svc) return back("off");

  const open = await (await supabaseServer()).rpc("seller_signup_open", { p_child: child, p_again: again });
  if (open.error) return back(sellerProblem(open.error.message));
  const row = open.data as string;
  try {
    const account = await accountFor(row, me.userId, svc);
    // Stripe also sends people back when it has closed the account. Ask first, so nobody goes round in circles.
    if (again) {
      await syncSeller(account);
      const now = await (await supabaseServer()).rpc("seller_signup_view", { p_child: child });
      if ((now.data as { state?: string } | null)?.state === "blocked") return back("closed");
    }
    const link = await stripe<{ url: string }>("POST", "/account_links", {
      account, type: "account_onboarding", collection_options: { fields: "eventually_due" },
      refresh_url: `${origin}/pay/seller/open${who && `?${who}`}`, return_url: `${origin}/pay/seller?back=1${who && `&${who}`}`,
    });
    return NextResponse.redirect(link.url, 303);
  } catch (e) {
    console.error("seller.open", e instanceof Error ? e.message : e);
    return back("failed");
  }
}
