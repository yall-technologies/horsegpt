// AI cost maths. Pure, so it is unit tested. No keys or secrets here.
// Prices are US dollars per million tokens (input / output): the Admin setting ai_price_table, from https://ollama.com/pricing.
// A model that is not listed costs 0 and is recorded with its tokens only; we never guess a price.
const BARE_1e6 = 1e6;
const BARE_1_000_000 = 1_000_000;
export type Price = { in: number; out: number };

export const DEFAULT_CAP_USD = 500;

function pricesIn(table: unknown): Record<string, Price> {
  if (typeof table !== "object" || table === null) return {};
  return Object.fromEntries(Object.entries(table as Record<string, Partial<Price> | null>)
    .filter(([, v]) => Number.isFinite(v?.in) && Number.isFinite(v?.out)).map(([name, v]) => [name, { in: Number(v!.in), out: Number(v!.out) }]));
}

// "ollama/glm-5.4 (backup key)" or "glm-5.4" -> "glm-5.4"
export function modelName(label: string) {
  return label.replace(/^(ollama|openai-compat)\//, "").replace(/ \(backup key\)$/, "").trim();
}

export function priceFor(label: string, table: unknown): Price | null {
  return pricesIn(table)[modelName(label)] ?? null;
}

export function estimateCostUsd(label: string, inputTokens: number, outputTokens: number, table: unknown): number {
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
