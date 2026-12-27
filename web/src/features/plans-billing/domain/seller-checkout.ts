// A card page whose money goes to the seller's own Stripe account: what the database keeps about it, and what Stripe is asked for.
// Pure, so the unit tests can run it (tests/unit/seller-checkout.test.mjs).

/** One card page, as svc_seller_charge_open answers it. `wait`: the days Stripe is told to wait before paying this creator's bank. */
export type SellerCharge = {
  id: string; sale: string; account: string; amount: number; fee: number; percent: number; session: string | null; expires: number; wait: string | null;
};
export type SellerSaleKind = "ticket" | "course" | "video" | "membership" | "bill" | "gift";
type Params = Record<string, unknown>;

/**
 * Adds the seller to an ordinary card page. The page stays HorseGPT's own, so notices and return pages work as before; the seller
 * is the one selling (on_behalf_of) and Stripe moves the money to them, less our fee, the moment it is paid.
 * A membership's fee can only be a share of each month, so it is sent as a percent.
 */
export function sellerCheckoutParams(base: Params, c: SellerCharge): Params {
  const note = { seller_charge: c.id };
  const monthly = base.mode === "subscription";
  const name = monthly ? "subscription_data" : "payment_intent_data";
  const inner = (base[name] ?? {}) as Params;
  const fee = c.fee < 1 ? {} : monthly ? { application_fee_percent: c.percent } : { application_fee_amount: c.fee };
  return {
    ...base,
    expires_at: c.expires,
    metadata: { ...(base.metadata as Params | undefined), ...note },
    [name]: { ...inner, metadata: { ...(inner.metadata as Params | undefined), ...note }, on_behalf_of: c.account, transfer_data: { destination: c.account }, ...fee },
  };
}

/** Where Stripe would have sent the buyer after paying on this page. */
export const paidAddress = (params: Params, session: string) => String(params.success_url).replace("{CHECKOUT_SESSION_ID}", session);
