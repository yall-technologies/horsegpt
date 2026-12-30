// AI cost maths. Pure, so it is unit tested. No keys or secrets here.
// Prices are US dollars per million tokens (input / output), from https://ollama.com/pricing (checked 2026-12-16).
// A model that is not listed costs 0 and is recorded with its tokens only; we never guess a price.
// Override or add with AI_PRICES_JSON, e.g. {"kimi-k3.1-pro":{"in":3,"out":15}}.
const BARE_1e6 = 1e6;
const BARE_1_000_000 = 1_000_000;
export type Price = { in: number; out: number };

const PRICES: Record<string, Price> = {
  "gpt-oss:20b": { in: 0.07, out: 0.3 },
  "gpt-oss:120b": { in: 0.15, out: 0.6 },
  "glm-5.4": { in: 1.4, out: 4.4 },
  "kimi-k3": { in: 3, out: 15 },
  // Ollama's peak price (off-peak is $0.15 / $0.60), https://ollama.com/pricing, checked 2026-12-16 09:20Z. We record the peak price, so this is the upper estimate.
  "deepseek-v4.1-flash": { in: 0.3, out: 1.2 },
  // https://ollama.com/pricing lists "gemma4" at $0.14 in / $0.40 out (cached input $0.05), checked 2026-12-16 09:20Z.
  // The page names no size; we run gemma4:31b (read:vision), so that tag uses the one gemma4 price listed.
  "gemma4": { in: 0.14, out: 0.4 },
  "gemma4:31b": { in: 0.14, out: 0.4 },
};

export const DEFAULT_CAP_USD = 500;

function overrides(json: string | undefined): Record<string, Price> {
  if (!json) return {};
  try {
    const o = JSON.parse(json) as Record<string, Partial<Price>>;
    const out: Record<string, Price> = {};
    for (const [k, v] of Object.entries(o)) if (Number.isFinite(v?.in) && Number.isFinite(v?.out)) out[k] = { in: Number(v.in), out: Number(v.out) };
    return out;
  } catch { return {}; }
}

// "ollama/glm-5.4 (backup key)" or "glm-5.4" -> "glm-5.4"
export function modelName(label: string) {
  return label.replace(/^(ollama|openai-compat)\//, "").replace(/ \(backup key\)$/, "").trim();
}

function pricesIn(table: unknown): Record<string, Price> {
  if (typeof table !== "object" || table === null) return {};
  return Object.fromEntries(Object.entries(table as Record<string, Partial<Price> | null>)
    .filter(([, v]) => Number.isFinite(v?.in) && Number.isFinite(v?.out)).map(([name, v]) => [name, { in: Number(v!.in), out: Number(v!.out) }]));
}

export function priceFor(label: string, table: unknown = process.env.AI_PRICES_JSON): Price | null {
  const name = modelName(label);
  if (typeof table === "string" || table === undefined) return { ...PRICES, ...overrides(table) }[name] ?? null;
  return pricesIn(table)[name] ?? null;
}

export function estimateCostUsd(label: string, inputTokens: number, outputTokens: number, table?: unknown): number {
  const p = priceFor(label, table);
  if (!p) return 0;
  const usd = (Math.max(0, inputTokens) * p.in + Math.max(0, outputTokens) * p.out) / BARE_1_000_000;
  return Math.round(usd * BARE_1e6) / BARE_1e6;
}

// The monthly cap: the admin setting first, then AI_MONTHLY_CAP_USD, then $500.
export function capUsd(setting: unknown, env: string | undefined = process.env.AI_MONTHLY_CAP_USD): number {
  if (typeof setting === "number" && setting > 0) return setting;
  const e = Number(env);
  return Number.isFinite(e) && e > 0 ? e : DEFAULT_CAP_USD;
}

export function monthStartUtc(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}
