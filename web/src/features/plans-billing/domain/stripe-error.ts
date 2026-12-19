// A Stripe call that failed, with Stripe's HTTP status (503 = Stripe not set up for test mode, or a live object refused).
export class StripeError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
  }
}
