const KINDS: Record<string, string> = {
  error_spike: "Error that keeps happening",
  payment_failed: "Payment failed",
  webhook_failed: "Payment message not handled",
  chargeback: "Payment disputed",
};

export const alertKind = (kind: string): string => KINDS[kind] ?? "Something to check";
