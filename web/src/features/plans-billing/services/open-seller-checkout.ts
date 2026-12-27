import "server-only";
import { supabaseService } from "@core/supabase/service";
import { paidAddress, sellerCheckoutParams, type SellerCharge, type SellerSaleKind } from "../domain/seller-checkout";
import { closeSellerPage, type SellerPageState } from "./close-seller-page";
import { stripe } from "./stripe-request";

type Svc = NonNullable<ReturnType<typeof supabaseService>>;
export type SellerSale = {
  kind: SellerSaleKind;
  /** The row the payment is for: the ticket, the purchase, the membership, the bill or the gift. */
  sale: string;
  buyer: string;
  qty?: number;
  /** The ordinary card page for that row. A repeated tap can go on with an earlier tap's row, so it is asked for by name. */
  page: (sale: string) => Record<string, unknown>;
};
export type SellerCheckout = { url: string } | { problem: "no_cards" | "failed" };
/** An open page that no longer fits is closed and asked for again; twice is enough. */
const TRIES = 3;

/**
 * Opens the card page that pays the seller's own Stripe account, or goes on with the one this buyer has open already.
 * Null while seller sign-up is off: the sale is then paid the way it always was. Who is paid, how much, and the fee
 * come from the database, never from the page the buyer pressed.
 */
export async function openSellerCheckout(s: SellerSale): Promise<SellerCheckout | null> {
  const svc = supabaseService();
  if (!svc) return { problem: "failed" };
  try {
    for (let i = 0; i < TRIES; i += 1) {
      const got = await svc.rpc("svc_seller_charge_open", { p_kind: s.kind, p_sale: s.sale, p_buyer: s.buyer, p_qty: s.qty ?? 1 });
      if (got.error) return { problem: /HG_NO_CARDS/.test(got.error.message) ? "no_cards" : "failed" };
      if (!got.data) return null;
      const c = got.data as SellerCharge & { close?: string };
      if (c.close) {
        if (!(await closeSellerPage(svc, c.close, String(c.session)))) return { problem: "failed" };
        continue;
      }
      const went = c.session ? await goOn(svc, s, c, c.session) : await start(svc, s, c);
      if (went) return went;
    }
  } catch (e) {
    console.error("seller.checkout", s.kind, e instanceof Error ? e.message : e);
  }
  return { problem: "failed" };
}

/** The page this buyer opened before. Null when it ran out, so a new one is needed. */
async function goOn(svc: Svc, s: SellerSale, c: SellerCharge, session: string): Promise<SellerCheckout | null> {
  const page = await stripe<SellerPageState>("GET", `/checkout/sessions/${session}`);
  if (page.status === "complete") return { url: paidAddress(s.page(c.sale), session) };
  if (page.status === "open" && page.url) return { url: page.url };
  const done = await svc.rpc("svc_seller_charge_closed", { p_charge: c.id });
  if (done.error) throw new Error(done.error.message);
  return null;
}

/** A new page. Two taps at once ask Stripe under one name, so Stripe opens one page. */
async function start(svc: Svc, s: SellerSale, c: SellerCharge): Promise<SellerCheckout> {
  if (c.wait) await setWait(svc, c.account, c.wait);
  const page = await stripe<SellerPageState>("POST", "/checkout/sessions", sellerCheckoutParams(s.page(c.sale), c), `hg-seller-${c.id}`);
  if (!page.url) return { problem: "failed" };
  const kept = await svc.rpc("svc_seller_charge_saved", { p_charge: c.id, p_session: page.id });
  if (kept.error) throw new Error(kept.error.message);
  if (kept.data === true) return { url: page.url };
  await closeSellerPage(svc, c.id, page.id);
  return { problem: "no_cards" };
}

/** Tells Stripe how long to hold a creator's money before it goes to their bank. Not told means no sale. */
async function setWait(svc: Svc, account: string, wait: string): Promise<void> {
  await stripe("POST", `/accounts/${account}`, { settings: { payouts: { schedule: { delay_days: wait } } } });
  const kept = await svc.rpc("svc_seller_wait_set", { p_account: account, p_days: wait === "minimum" ? null : Number(wait) });
  if (kept.error) throw new Error(kept.error.message);
}
