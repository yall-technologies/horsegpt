// A $50 class with a $5 office charge costs $50: the office charge comes out of the entry fee, it isn't added to it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { entryCents, entryFees } from "../../src/features/chat-ai/domain/entry-price.ts";

const dollars = (cents) => `$${cents / 100}`;
const open4D = { entry_fee_cents: 5000, office_fee_cents: 500 };

test("the price to enter is the entry fee alone", () => {
  assert.equal(entryCents(open4D), 5000);
  assert.deepEqual(entryFees(open4D, dollars), { fee: "$50", office_charge_already_in_the_fee: "$5" });
  assert.deepEqual(entryFees({ entry_fee_cents: 5000, office_fee_cents: 0 }, dollars), { fee: "$50" });
});

test("chat takes every entry price from there", () => {
  const read = (f) => readFileSync(new URL(`../../src/features/chat-ai/${f}`, import.meta.url), "utf8");
  assert.match(read("config/agent-actions/enter-show.ts"), /const fee = entryCents\(c\);/);
  assert.match(read("services/agent-tools.ts"), /entry_fee: entryCents\(c\) \/ 100/);
  assert.match(read("services/shortcut-tools.ts"), /name: cls\.name, \.\.\.entryFees\(cls, money\)/);
  for (const f of ["config/agent-actions/enter-show.ts", "services/agent-tools.ts"]) assert.doesNotMatch(read(f), /office_fee/, f);
});
