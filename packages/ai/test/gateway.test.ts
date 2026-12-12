import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AllModelsFailedError,
  BudgetExceededError,
  ProviderError,
  UnpricedModelError,
  anthropic,
  createGateway,
  memoryUsageStore,
  openAICompatible,
  parseModelList,
  pricesFromEnv,
  routesFromEnv,
  scripted,
} from '../src/index.ts';
import type { Provider } from '../src/index.ts';

const req = { messages: [{ role: 'user' as const, content: 'How many runs at the 2025 NFR?' }] };

function failing(name: string, status: number): Provider {
  return {
    name,
    async chat() {
      throw new ProviderError(name, `returned ${status}`, status);
    },
  };
}

test('parseModelList keeps colons inside model names', () => {
  assert.deepEqual(parseModelList('ollama:gpt-oss:120b, openrouter:x/y'), [
    { provider: 'ollama', model: 'gpt-oss:120b' },
    { provider: 'openrouter', model: 'x/y' },
  ]);
  assert.throws(() => parseModelList('nocolon'));
});

test('routes and prices come from settings, not from code', () => {
  const env = {
    HGPT_MODEL_ANSWER: 'a:m1,b:m2',
    HGPT_PRICES: JSON.stringify({ 'a:m1': { inputPerMillion: 1, outputPerMillion: 2 } }),
  };
  assert.equal(routesFromEnv(env).answer?.length, 2);
  assert.equal(pricesFromEnv(env)['a:m1']?.outputPerMillion, 2);
  assert.throws(() => pricesFromEnv({ HGPT_PRICES: '{"a:m":{"inputPerMillion":-1,"outputPerMillion":0}}' }));
});

test('uses the first model and records the cost', async () => {
  const usage = memoryUsageStore();
  const gw = createGateway({
    providers: [scripted('mock', () => 'hello')],
    routes: { answer: [{ provider: 'mock', model: 'm' }] },
    prices: { 'mock:m': { inputPerMillion: 1_000_000, outputPerMillion: 1_000_000 } },
    monthlyCapUsd: 1000,
    usage,
  });
  const out = await gw.chat('answer', req);
  assert.equal(out.text, 'hello');
  assert.equal(out.fallbacks, 0);
  assert.ok(out.costUsd > 0);
  assert.equal(usage.rows.length, 1);
  assert.equal(usage.rows[0]!.ok, true);
});

test('falls back to the next model when one fails, and logs the failure', async () => {
  const usage = memoryUsageStore();
  const gw = createGateway({
    providers: [failing('down', 503), scripted('backup', () => 'from backup')],
    routes: { answer: [{ provider: 'down', model: 'x' }, { provider: 'backup', model: 'y' }] },
    prices: { 'down:x': { inputPerMillion: 0, outputPerMillion: 0 }, 'backup:y': { inputPerMillion: 0, outputPerMillion: 0 } },
    monthlyCapUsd: 10,
    usage,
  });
  const out = await gw.chat('answer', req);
  assert.equal(out.text, 'from backup');
  assert.equal(out.provider, 'backup');
  assert.equal(out.fallbacks, 1);
  assert.deepEqual(usage.rows.map((r) => r.ok), [false, true]);
});

test('says clearly when every model fails', async () => {
  const gw = createGateway({
    providers: [failing('a', 401), failing('b', 500)],
    routes: { answer: [{ provider: 'a', model: 'x' }, { provider: 'b', model: 'y' }] },
    prices: { 'a:x': { inputPerMillion: 0, outputPerMillion: 0 }, 'b:y': { inputPerMillion: 0, outputPerMillion: 0 } },
    monthlyCapUsd: 10,
    usage: memoryUsageStore(),
  });
  await assert.rejects(gw.chat('answer', req), (e: unknown) => e instanceof AllModelsFailedError && e.attempts.length === 2);
});

test('stops before calling any model once the monthly cap is reached', async () => {
  const usage = memoryUsageStore();
  const now = () => new Date('2026-12-12T10:00:00Z');
  await usage.record({ at: '2026-12-01T00:00:00Z', task: 'answer', provider: 'p', model: 'm', inputTokens: 0, outputTokens: 0, costUsd: 25, latencyMs: 1, ok: true });
  let called = false;
  const spy: Provider = { name: 'p', async chat() { called = true; return { text: '', inputTokens: 0, outputTokens: 0 }; } };
  const gw = createGateway({
    providers: [spy],
    routes: { answer: [{ provider: 'p', model: 'm' }] },
    prices: { 'p:m': { inputPerMillion: 0, outputPerMillion: 0 } },
    monthlyCapUsd: 25,
    usage,
    now,
  });
  await assert.rejects(gw.chat('answer', req), BudgetExceededError);
  assert.equal(called, false);
});

test('last month spending does not count against this month', async () => {
  const usage = memoryUsageStore();
  await usage.record({ at: '2026-11-30T23:00:00Z', task: 'answer', provider: 'p', model: 'm', inputTokens: 0, outputTokens: 0, costUsd: 999, latencyMs: 1, ok: true });
  assert.equal(await usage.monthToDateUsd(new Date('2026-12-02T00:00:00Z')), 0);
});

test('refuses at start-up to use a model with no price or an unknown provider', () => {
  assert.throws(
    () => createGateway({ providers: [scripted('p', () => '')], routes: { answer: [{ provider: 'p', model: 'm' }] }, prices: {}, monthlyCapUsd: 1, usage: memoryUsageStore() }),
    UnpricedModelError,
  );
  assert.throws(() =>
    createGateway({ providers: [], routes: { answer: [{ provider: 'p', model: 'm' }] }, prices: { 'p:m': { inputPerMillion: 0, outputPerMillion: 0 } }, monthlyCapUsd: 1, usage: memoryUsageStore() }),
  );
});

test('OpenAI-style providers send the right request and read tokens', async () => {
  let sent: { url: string; body: any; headers: any } | undefined;
  const fakeFetch = (async (url: string, init: any) => {
    sent = { url, body: JSON.parse(init.body), headers: init.headers };
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }], usage: { prompt_tokens: 7, completion_tokens: 3 } }), { status: 200 });
  }) as unknown as typeof fetch;
  const p = openAICompatible({ name: 'openrouter', baseUrl: 'https://example.test/v1/', apiKey: 'TEST_KEY', fetchImpl: fakeFetch });
  const out = await p.chat('some/model', { ...req, json: true });
  assert.equal(sent!.url, 'https://example.test/v1/chat/completions');
  assert.equal(sent!.body.model, 'some/model');
  assert.deepEqual(sent!.body.response_format, { type: 'json_object' });
  assert.equal(sent!.headers.authorization, 'Bearer TEST_KEY');
  assert.deepEqual([out.text, out.inputTokens, out.outputTokens], ['ok', 7, 3]);
});

test('Anthropic provider moves the system message to its own field', async () => {
  let body: any;
  const fakeFetch = (async (_url: string, init: any) => {
    body = JSON.parse(init.body);
    return new Response(JSON.stringify({ content: [{ type: 'text', text: 'hi' }], usage: { input_tokens: 4, output_tokens: 2 } }), { status: 200 });
  }) as unknown as typeof fetch;
  const p = anthropic({ apiKey: 'TEST_KEY', fetchImpl: fakeFetch });
  const out = await p.chat('m', { messages: [{ role: 'system', content: 'be brief' }, { role: 'user', content: 'q' }] });
  assert.equal(body.system, 'be brief');
  assert.equal(body.messages.length, 1);
  assert.equal(out.text, 'hi');
});

test('a 429 from a provider is marked as worth retrying, a 401 is not', async () => {
  const mk = (status: number) => openAICompatible({ name: 'x', baseUrl: 'https://e.test', fetchImpl: (async () => new Response('nope', { status })) as unknown as typeof fetch });
  await assert.rejects(mk(429).chat('m', req), (e: unknown) => e instanceof ProviderError && e.retryable);
  await assert.rejects(mk(401).chat('m', req), (e: unknown) => e instanceof ProviderError && !e.retryable);
});
