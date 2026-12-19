// My Horses W8: where a fact came from, in plain words, and the "Registry says X, you have Y" line (ST-038).
import { test } from "node:test";
import assert from "node:assert/strict";
import { factLine, isSide, sourceWords } from "../../src/features/my-horses/domain/fact-words.ts";

test("conflict and suggestion lines name the source", () => {
  assert.equal(factLine("registry", "2018", "2019", "conflict"), "The registry says 2018, you have 2019");
  assert.equal(factLine("paper", "1234567", null, "suggested"), "Your papers suggest 1234567");
  assert.equal(sourceWords("bogus"), "Someone");
});

test("only sire and dam are sides", () => {
  assert.ok(isSide("sire") && isSide("dam") && !isSide("damsire") && !isSide(null));
});
