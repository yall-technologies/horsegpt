// Exponential backoff for Stripe webhook retries. Base and max attempts come from commerce_rules.
export function webhookBackoffSeconds(attempt: number, baseSeconds: number, maxAttempts: number): number {
  const capped = Math.min(Math.max(attempt, 1), maxAttempts);
  return baseSeconds ** capped;
}

export function webhookShouldDeadLetter(attempts: number, maxAttempts: number): boolean {
  return attempts >= maxAttempts;
}
