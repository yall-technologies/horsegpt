// Turns one AI key's answer into a short word staff can act on. Pure: no key, no network, no provider text goes out.
export type KeyVerdict = "ok" | "payment_due" | "no_credits" | "key_refused" | "model_missing" | "timed_out" | "failed";
export type KeyCheck = { readonly key: "main" | "backup"; readonly model: string; readonly result: KeyVerdict };

const RULES: readonly (readonly [RegExp, KeyVerdict])[] = [
  [/past due|update your payment/i, "payment_due"],
  [/usage credits|subscribe|quota|payment required|usage limit/i, "no_credits"],
  [/unauthori[sz]ed|forbidden|invalid.*key/i, "key_refused"],
  [/not found|no such model|retired/i, "model_missing"],
  [/timed? ?out|abort/i, "timed_out"],
];

export function keyVerdict(error: unknown): KeyVerdict {
  const message = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return RULES.find(([pattern]) => pattern.test(message))?.[1] ?? "failed";
}
