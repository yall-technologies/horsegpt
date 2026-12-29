// Turns one AI key's answer into a short word staff can act on. Pure: no key, no network, no provider text goes out.
export type KeyVerdict = "ok" | "no_credits" | "key_refused" | "model_missing" | "timed_out" | "busy" | "provider_down" | "failed";
export type KeyCheck = { readonly key: "main" | "backup"; readonly model: string; readonly result: KeyVerdict };

const RULES: readonly (readonly [RegExp, KeyVerdict])[] = [
  [/usage credits|subscribe|quota|payment required|usage limit/i, "no_credits"],
  [/unauthori[sz]ed|forbidden|invalid.*key/i, "key_refused"],
  [/not found|no such model|retired/i, "model_missing"],
  [/timed? ?out|abort/i, "timed_out"],
];

// When the words say nothing, the answer's number does.
const REFUSED = 401, UNPAID = 402, FORBIDDEN = 403, MISSING = 404, BUSY = 429, SERVER_ERROR = 500;
const BY_STATUS: Readonly<Record<number, KeyVerdict>> = { [REFUSED]: "key_refused", [UNPAID]: "no_credits", [FORBIDDEN]: "key_refused", [MISSING]: "model_missing", [BUSY]: "busy" };

function byStatus(error: unknown): KeyVerdict {
  const status = (error as { statusCode?: unknown } | null)?.statusCode;
  if (typeof status !== "number") return "failed";
  return BY_STATUS[status] ?? (status >= SERVER_ERROR ? "provider_down" : "failed");
}

export function keyVerdict(error: unknown): KeyVerdict {
  const message = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return RULES.find(([pattern]) => pattern.test(message))?.[1] ?? byStatus(error);
}
