import test from "node:test";
import assert from "node:assert/strict";
import { mergeDone, mergeRefusal } from "../../src/features/my-horses/domain/merge-words.ts";

test("a refusal says what is in the way, and an unknown one still reads plainly", () => {
  assert.match(mergeRefusal("HG_BUSY: listings"), /because it has a sale ad\./);
  assert.match(mergeRefusal("HG_BUSY: something_new"), /something else still uses it/);
  assert.match(mergeRefusal("HG_DIFFERENT: x"), /two different horses/);
  assert.match(mergeRefusal("timeout"), /Nothing changed/);
});

test("the answer counts what moved and what stayed", () => {
  assert.equal(mergeDone(1, 0), "Put together. 1 record moved here.");
  assert.match(mergeDone(4, 2), /4 records moved here\. 2 records stayed/);
});
