import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createGateway } from './gateway.ts';
import type { Gateway } from './gateway.ts';
import { anthropic, openAICompatible } from './providers.ts';
import type { ModelChoice, ModelPrice, Provider, Task, UsageRecord, UsageStore } from './types.ts';

export const TASKS: Task[] = ['answer', 'grade', 'council', 'cheap'];

/**
 * Reads "provider:model,provider:model" lists, for example
 *   HGPT_MODEL_ANSWER=openrouter:anthropic/claude-sonnet-4.5,ollama:gpt-oss:120b
 * Only the first colon splits provider from model, so model names may contain colons.
 */
export function parseModelList(value: string | undefined): ModelChoice[] {
  if (!value) return [];
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const at = s.indexOf(':');
      if (at <= 0 || at === s.length - 1) throw new Error(`"${s}" should look like provider:model`);
      return { provider: s.slice(0, at), model: s.slice(at + 1) };
    });
}

export function routesFromEnv(env: Record<string, string | undefined>): Partial<Record<Task, ModelChoice[]>> {
  const routes: Partial<Record<Task, ModelChoice[]>> = {};
  for (const t of TASKS) {
    const list = parseModelList(env[`HGPT_MODEL_${t.toUpperCase()}`]);
    if (list.length) routes[t] = list;
  }
  return routes;
}

/**
 * Prices come from HGPT_PRICES, a JSON object keyed "provider:model" with dollars per million tokens:
 *   {"openrouter:some/model":{"inputPerMillion":3,"outputPerMillion":15},"ollama:gpt-oss:120b":{"inputPerMillion":0,"outputPerMillion":0}}
 * We don't ship built-in prices, because prices change and a stale price would make the budget cap wrong.
 */
export function pricesFromEnv(env: Record<string, string | undefined>): Record<string, ModelPrice> {
  if (!env.HGPT_PRICES) return {};
  const parsed = JSON.parse(env.HGPT_PRICES) as Record<string, ModelPrice>;
  for (const [k, p] of Object.entries(parsed)) {
    if (typeof p?.inputPerMillion !== 'number' || typeof p?.outputPerMillion !== 'number' || p.inputPerMillion < 0 || p.outputPerMillion < 0) {
      throw new Error(`HGPT_PRICES entry "${k}" needs inputPerMillion and outputPerMillion as numbers of 0 or more`);
    }
  }
  return parsed;
}

/** Sets up only the providers whose key (or local address) is present. */
export function providersFromEnv(env: Record<string, string | undefined>, fetchImpl?: typeof fetch): Provider[] {
  const out: Provider[] = [];
  if (env.OPENROUTER_API_KEY) out.push(openAICompatible({ name: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1', apiKey: env.OPENROUTER_API_KEY, fetchImpl }));
  if (env.OPENAI_API_KEY) out.push(openAICompatible({ name: 'openai', baseUrl: 'https://api.openai.com/v1', apiKey: env.OPENAI_API_KEY, fetchImpl }));
  if (env.XAI_API_KEY) out.push(openAICompatible({ name: 'xai', baseUrl: 'https://api.x.ai/v1', apiKey: env.XAI_API_KEY, fetchImpl }));
  if (env.ANTHROPIC_API_KEY) out.push(anthropic({ apiKey: env.ANTHROPIC_API_KEY, fetchImpl }));
  if (env.OLLAMA_BASE_URL) out.push(openAICompatible({ name: 'ollama', baseUrl: env.OLLAMA_BASE_URL, apiKey: env.OLLAMA_API_KEY, fetchImpl }));
  if (env.CUSTOM_AI_BASE_URL) {
    out.push(openAICompatible({ name: env.CUSTOM_AI_NAME ?? 'custom', baseUrl: env.CUSTOM_AI_BASE_URL, apiKey: env.CUSTOM_AI_API_KEY, fetchImpl }));
  }
  return out;
}

/** Appends one JSON line per call. Simple, readable, and safe to keep out of git (see .gitignore). */
export function fileUsageStore(path: string): UsageStore {
  return {
    async monthToDateUsd(at: Date) {
      const month = at.toISOString().slice(0, 7);
      let text = '';
      try {
        text = await readFile(path, 'utf8');
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') return 0;
        throw err;
      }
      let sum = 0;
      for (const line of text.split('\n')) {
        if (!line.trim()) continue;
        const row = JSON.parse(line) as UsageRecord;
        if (row.at.startsWith(month)) sum += row.costUsd;
      }
      return sum;
    },
    async record(entry: UsageRecord) {
      await mkdir(dirname(path), { recursive: true });
      await appendFile(path, JSON.stringify(entry) + '\n', 'utf8');
    },
  };
}

/** One call that turns environment settings into a ready gateway. */
export function gatewayFromEnv(env: Record<string, string | undefined> = process.env): Gateway {
  const cap = Number(env.HGPT_MONTHLY_AI_CAP_USD ?? '0');
  if (!Number.isFinite(cap) || cap < 0) throw new Error('HGPT_MONTHLY_AI_CAP_USD must be a number of 0 or more');
  return createGateway({
    providers: providersFromEnv(env),
    routes: routesFromEnv(env),
    prices: pricesFromEnv(env),
    monthlyCapUsd: cap,
    usage: fileUsageStore(env.HGPT_USAGE_LOG ?? 'var/ai-usage.jsonl'),
  });
}
