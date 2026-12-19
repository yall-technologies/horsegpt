// StatBook W21: chances of placing are a statistic from real times; BET-1 keeps money and betting words out of StatBook.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { chanceOfPlacing, chanceWords } from "../../src/features/results-standings/domain/chances.ts";

test("share of my runs that would have placed against this field", () => {
  const c = chanceOfPlacing([15.0, 15.4, 16.2, 15.1], [15.05, 15.2, 15.3, 15.6, 16.0], 2, 3);
  assert.deepEqual(c, { places: 2, share: 0.5, runs: 4 });
  assert.match(chanceWords(c), /^50 in 100 of your last 4 runs would have placed in the top 2/);
});

test("too few runs (Admin minimum) says so instead of guessing", () => {
  assert.equal(chanceOfPlacing([15.0], [15.1], 1, 3), null);
  assert.equal(chanceWords(null), "Not enough runs yet to say.");
});

test("BET-1: no betting words or money odds anywhere in StatBook code", () => {
  const root = new URL("../../src/features/results-standings/", import.meta.url).pathname;
  const files = [];
  const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(n)) files.push(p); } };
  walk(root);
  const bad = /\b(bets?|betting|wagers?|odds|parlay|sportsbook|moneyline|bookmaker)\b/i;
  const hits = files.flatMap((f) => readFileSync(f, "utf8").replace(/BET-1/g, "").split("\n").map((l, i) => [f, i + 1, l])
    .filter(([, , l]) => bad.test(l) && !/never "odds"|no odds for money|no bet links/i.test(l)));
  assert.deepEqual(hits.map(([f, n]) => `${f}:${n}`), []);
});
