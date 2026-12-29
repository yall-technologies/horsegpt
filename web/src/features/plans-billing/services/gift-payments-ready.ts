import "server-only";
import { payments } from "./payments";

// Gifts, fundraisers and tickets take card payments only with a Stripe test key (sk_test_). Plan checkout uses the stricter
// payments().ready() (it also needs STRIPE_MODE=test).
export const giftPaymentsReady = () => payments().quickReady();
