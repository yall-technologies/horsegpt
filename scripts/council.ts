// Runs a council review and writes a decision record.
//   node scripts/council.ts "Topic in plain words" path/to/material.md [more files...]
// Models come from settings: HGPT_MODEL_COUNCIL for every seat, or HGPT_COUNCIL_MODEL_<SEAT> (for example
// HGPT_COUNCIL_MODEL_CFO=openrouter:some/model) to give one seat a different model.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createGateway, fileUsageStore, parseModelList, pricesFromEnv, providersFromEnv, gatewayFromEnv } from '../packages/ai/src/index.ts';
import type { Gateway } from '../packages/ai/src/index.ts';
import { decisionRecord, runCouncil } from '../packages/council/src/index.ts';
import type { AskSeat } from '../packages/council/src/index.ts';

const root = new URL('..', import.meta.url).pathname;

export function seatGateways(env: Record<string, string | undefined>): (seatId: string) => Gateway {
  const shared = gatewayFromEnv(env);
  const cache = new Map<string, Gateway>();
  return (seatId: string) => {
    const override = env[`HGPT_COUNCIL_MODEL_${seatId.toUpperCase().replace(/-/g, '_')}`];
    if (!override) return shared;
    if (!cache.has(seatId)) {
      cache.set(
        seatId,
        createGateway({
          providers: providersFromEnv(env),
          routes: { council: parseModelList(override) },
          prices: pricesFromEnv(env),
          monthlyCapUsd: Number(env.HGPT_MONTHLY_AI_CAP_USD ?? '0'),
          usage: fileUsageStore(env.HGPT_USAGE_LOG ?? 'var/ai-usage.jsonl'),
        }),
      );
    }
    return cache.get(seatId)!;
  };
}

export async function councilToFile(topic: string, material: string, ask: AskSeat, date = new Date().toISOString().slice(0, 10)): Promise<string> {
  const result = await runCouncil({ topic, material, ask });
  const dir = join(root, 'docs/decisions');
  mkdirSync(dir, { recursive: true });
  const next = Math.max(0, ...readdirSync(dir).map((f) => Number(f.slice(0, 4))).filter(Number.isFinite)) + 1;
  const slug = topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
  const file = join(dir, `${String(next).padStart(4, '0')}-${slug}.md`);
  writeFileSync(file, decisionRecord(result, next, date));
  return file;
}

async function main(): Promise<void> {
  const [topic, ...files] = process.argv.slice(2);
  if (!topic || files.length === 0) throw new Error('Usage: node scripts/council.ts "Topic" file [file...]');
  const material = files.map((f) => `--- ${f} ---\n${readFileSync(f, 'utf8')}`).join('\n\n').slice(0, 60_000);
  const gw = seatGateways(process.env);
  const ask: AskSeat = async (seat, system, user) => (await gw(seat.id).chat('council', { messages: [{ role: 'system', content: system }, { role: 'user', content: user }], json: true, maxTokens: 1200 })).text;
  const file = await councilToFile(topic, material, ask);
  console.log(`Decision record written: ${file.replace(root, '')}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
