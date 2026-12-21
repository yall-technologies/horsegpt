// Mandatory Idempotency-Key on checkout, entry cart, P2P send, and payout.
export const IDEMPOTENCY_HEADER = "idempotency-key";

export function readIdempotencyKey(header: string | null): string | null {
  const key = header?.trim() ?? "";
  return key.length > 0 ? key : null;
}

export function requireIdempotencyKey(header: string | null): string {
  const key = readIdempotencyKey(header);
  if (!key) throw new Error("HG_IDEMPOTENCY_REQUIRED");
  return key;
}
