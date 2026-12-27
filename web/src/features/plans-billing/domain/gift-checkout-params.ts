// The card page for a gift to a fundraiser, as Stripe is asked for it. Pure, so the unit tests can run it (tests/unit/seller-checkout.test.mjs).
const NAME_MAX = 120;

export type GiftPage = { amountCents: number; name: string; successUrl: string; cancelUrl: string; metadata: Record<string, string> };

export const giftCheckoutParams = (o: GiftPage): Record<string, unknown> => ({
  mode: "payment",
  success_url: o.successUrl,
  cancel_url: o.cancelUrl,
  line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: o.amountCents, product_data: { name: o.name.slice(0, NAME_MAX) } } }],
  submit_type: "donate",
  metadata: o.metadata,
});
