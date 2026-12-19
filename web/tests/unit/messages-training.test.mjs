// Messages BL-12: no AI-training or data-export code imports Messages' server door (private messages never train AI).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const SRC = new URL("../../src/", import.meta.url).pathname;
const files = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
});
const IMPORTS_MESSAGES = /from\s+["'](@features\/messages\/server|.*features\/messages\/(services|server))/;

test("AI core and any training or export code never import Messages' server door", () => {
  const scope = files(SRC).filter((p) => p.includes("/core/ai/") || /training|export/i.test(p.slice(SRC.length)));
  assert.ok(scope.length > 0, "no AI files found: the test would prove nothing");
  const bad = scope.filter((p) => IMPORTS_MESSAGES.test(readFileSync(p, "utf8")));
  assert.deepEqual(bad.map((p) => p.slice(SRC.length)), []);
});
