import "server-only";
import { isStripeTestKey } from "@features/social-feed";

// Gifts and fundraisers take card payments only with a Stripe test key (sk_test_). Note: plan checkout uses the stricter
// stripeReady (also needs STRIPE_MODE=test). Two Stripe clients exist; merging them is on the duplicate register.
export const giftPaymentsReady = () => isStripeTestKey(process.env.STRIPE_SECRET_KEY);
