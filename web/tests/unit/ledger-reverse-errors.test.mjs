import test from "node:test";
import assert from "node:assert/strict";
import { ledgerReverseError } from "../../src/features/plans-billing/domain/ledger-reverse-errors.ts";

test("each refusal from the database has its own plain answer", () => {
  assert.deepEqual(ledgerReverseError("HG_ALREADY_REVERSED: ledger entry"), { status: 409, message: "This sale was already reversed." });
  assert.equal(ledgerReverseError("HG_NOT_FOUND: ledger entry").status, 404);
  assert.equal(ledgerReverseError("HG_IS_REVERSAL: this entry is itself an undo").status, 409);
  assert.equal(ledgerReverseError('invalid input syntax for type uuid: "abc"').status, 400);
});

test("an unknown fault never shows database wording", () => {
  const { status, message } = ledgerReverseError('new row for relation "audit_log" violates check constraint');
  assert.equal(status, 500);
  assert.doesNotMatch(message, /audit_log|constraint/);
});
