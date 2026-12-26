// A Stripe Checkout session as the gift screens read it.
export type CheckoutSession = { id: string; url: string | null; payment_status: string; amount_total: number | null; currency: string | null; payment_intent?: unknown; metadata: Record<string, string> | null };
