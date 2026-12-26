// A Stripe call that failed, with Stripe's HTTP status (503 = Stripe not set up for test mode, or a live object refused).
export class StripeError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
