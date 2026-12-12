import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NOT_IN_DATA, answerQuestion, checkAnswer, memoryRetriever, numbersIn, postgrestRetriever } from '../src/index.ts';
import type { ChatPort } from '../src/index.ts';
import { FIXTURE } from './fixtures.ts';

/** A stand-in model that returns replies in order and counts calls. */
function fakeAi(replies: string[]): ChatPort & { calls: number } {
  const ai = {
    calls: 0,
    async chat() {
      const text = replies[Math.min(ai.calls, replies.length - 1)]!;
      ai.calls++;
      return { text, inputTokens: 10, outputTokens: 10, provider: 'fake', model: 'm', costUsd: 0.001, latencyMs: 1, fallbacks: 0 };
    },
  };
  return ai;
}

const retriever = memoryRetriever(FIXTURE);

test('search finds the right record and skips unrelated questions', async () => {
  const hits = await retriever.search('Who won the Test Classic 2025 open 1D?', 3);
  assert.equal(hits[0]!.id, 'fx-1');
  assert.equal((await retriever.search('weather in Paris tomorrow', 3)).length, 0);
});

test('with no matching data, no model is called and the answer says so', async () => {
  const ai = fakeAi(['{"answer":"made up","citations":["E1"],"notInData":false}']);
  const out = await answerQuestion('weather in Paris tomorrow', { retriever, ai });
  assert.equal(out.status, 'not_in_data');
  assert.equal(out.text, NOT_IN_DATA);
  assert.equal(ai.calls, 0);
});

test('a grounded answer comes back with its sources and data date', async () => {
  const ai = fakeAi(['{"answer":"Test Horse Alpha won with Rider One in 15.412 seconds [E1].","citations":["E1"],"notInData":false}']);
  const out = await answerQuestion('Who won the Test Classic 2025 open 1D?', { retriever, ai });
  assert.equal(out.status, 'answered');
  assert.equal(out.citations[0]!.id, 'fx-1');
  assert.equal(out.dataThrough, '2025-06-30');
});

test('a made-up number is caught, the model gets one more try, then the answer is held back', async () => {
  const bad = '{"answer":"Test Horse Alpha won in 14.9 seconds [E1].","citations":["E1"],"notInData":false}';
  const ai = fakeAi([bad, bad]);
  const out = await answerQuestion('Who won the Test Classic 2025 open 1D?', { retriever, ai });
  assert.equal(out.status, 'unverified');
  assert.equal(ai.calls, 2);
  assert.match(out.problems.join(' '), /14.9/);
  assert.equal(out.citations.length, 0, 'nothing unverified is shown');
});

test('the second try can fix the first', async () => {
  const ai = fakeAi([
    '{"answer":"It won in 14.9 [E1].","citations":["E1"],"notInData":false}',
    '{"answer":"It won in 15.412 seconds [E1].","citations":["E1"],"notInData":false}',
  ]);
  const out = await answerQuestion('Who won the Test Classic 2025 open 1D?', { retriever, ai });
  assert.equal(out.status, 'answered');
  assert.equal(out.costUsd, 0.002);
});

test('the model saying the data does not answer it is respected', async () => {
  const ai = fakeAi(['{"answer":"","citations":[],"notInData":true}']);
  const out = await answerQuestion('Test Classic 2025 open 1D sire of second place', { retriever, ai });
  assert.equal(out.status, 'not_in_data');
});

test('the grounding check', () => {
  assert.deepEqual(numbersIn('Earned $48,250 in 31 runs [E2]'), [48250, 31]);
  assert.equal(checkAnswer('Earned $48,250 [E2]', ['E2'], [FIXTURE[0]!, FIXTURE[1]!].map((e) => ({ ...e, score: 1 }))).ok, true);
  const ev = [{ ...FIXTURE[0]!, score: 1 }];
  assert.match(checkAnswer('Won [E1]', [], ev).problems.join(), /no citations/);
  assert.match(checkAnswer('Won [E4]', ['E4'], ev).problems.join(), /doesn't exist/);
  assert.match(checkAnswer('Won [E1] by 3 lengths', ['E1'], ev).problems.join(), /number 3/);
});

test('garbage replies are not shown', async () => {
  const ai = fakeAi(['Sure! Test Horse Alpha won.']);
  const out = await answerQuestion('Who won the Test Classic 2025 open 1D?', { retriever, ai });
  assert.equal(out.status, 'unverified');
});

test('the database search only reads', async () => {
  let method = '';
  let url = '';
  const r = postgrestRetriever({
    baseUrl: 'https://example.test/rest/v1/',
    apiKey: 'TEST_READONLY',
    view: 'search_results',
    searchColumn: 'fts',
    fetchImpl: (async (u: string, init: { method: string }) => {
      url = u;
      method = init.method;
      return new Response(JSON.stringify([{ id: 1, source: 's', title: 't', text: 'x', data_date: '2025-01-01' }]), { status: 200 });
    }) as unknown as typeof fetch,
  });
  const hits = await r.search('Test Horse Alpha', 5);
  assert.equal(method, 'GET');
  assert.match(url, /search_results\?select=.*fts=wfts\.test%20horse%20alpha&limit=5/);
  assert.equal(hits[0]!.id, '1');
});
