import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SEATS, decisionRecord, runCouncil } from '../src/index.ts';
import type { AskSeat } from '../src/index.ts';

const finding = (title: string, severity = 'major') => JSON.stringify({ findings: [{ severity, title, detail: 'd', fix: `fix ${title}` }] });
const empty = JSON.stringify({ findings: [] });

test('stops as soon as a round brings nothing new, and drops repeats', async () => {
  let round = 0;
  const ask: AskSeat = async (seat, system) => {
    if (seat.id === 'chair') return JSON.stringify({ decision: 'fix-first', fixes: ['a'], deleteOrSimplify: 'drop x', summary: 's' });
    if (seat.id === 'ceo' && system.includes('CEO')) round++;
    if (round === 1) return seat.id === 'cto' ? finding('No rate limit') : seat.id === 'cfo' ? finding('No rate-limit!') : empty;
    return empty;
  };
  const r = await runCouncil({ topic: 't', material: 'm', ask, maxRounds: 5 });
  assert.equal(r.rounds, 2);
  assert.equal(r.findings.length, 1, 'the same finding from two seats counts once');
  assert.equal(r.chair.deleteOrSimplify, 'drop x');
});

test('a blocker can never be waved through', async () => {
  const ask: AskSeat = async (seat) =>
    seat.id === 'chair' ? JSON.stringify({ decision: 'go', fixes: [], deleteOrSimplify: '', summary: '' }) : seat.id === 'counsel' ? finding('Referral pay needs a lawyer', 'blocker') : empty;
  const r = await runCouncil({ topic: 't', material: 'm', ask });
  assert.equal(r.chair.decision, 'fix-first');
});

test('seats that fail or reply with junk are named, and the chair falls back to the blocker rule', async () => {
  const ask: AskSeat = async (seat) => {
    if (seat.id === 'cto') throw new Error('down');
    if (seat.id === 'cfo') return 'not json';
    if (seat.id === 'chair') throw new Error('down');
    return seat.id === 'customer' ? finding('Answers hard to read', 'blocker') : empty;
  };
  const r = await runCouncil({ topic: 't', material: 'm', ask });
  assert.deepEqual(r.failedSeats.sort(), ['cfo', 'cto']);
  assert.equal(r.chair.decision, 'fix-first');
});

test('the decision record reads like a document', async () => {
  const ask: AskSeat = async (seat) => (seat.id === 'chair' ? JSON.stringify({ decision: 'go', fixes: [], deleteOrSimplify: 'one less screen', summary: 'Fine.' }) : empty);
  const r = await runCouncil({ topic: 'Use TypeScript', material: 'm', ask });
  const md = decisionRecord(r, 7, '2026-12-12');
  assert.match(md, /^# 0007\. Use TypeScript/);
  assert.match(md, /Decision: go/);
  assert.equal(SEATS.length, 9);
});
