// Events and Entries: the words for requests to the show office, and the amounts when it takes money.
import assert from "node:assert/strict";
import test from "node:test";
import { answeredWords, askedWords, dollarsInput, isPayHow, isRequestKind, leftCents, myAsk, officeAsk, statusWords } from "../../src/features/events-entries/domain/requests.ts";

test("requests: a hand-over waits for the person, then the office", () => {
  const r = { kind: "pass", to_name: "Sample Rider" };
  assert.equal(statusWords({ ...r, status: "asked" }), "Waiting for Sample Rider");
  assert.equal(statusWords({ ...r, status: "agreed" }), "Waiting for the office");
  assert.equal(statusWords({ kind: "credit", status: "asked", to_name: null }), "Waiting for the office");
  assert.equal(statusWords({ ...r, status: "no" }), "No");
});
test("requests: said to the member and to the office", () => {
  assert.equal(myAsk({ kind: "horse", to_name: null, to_horse: "Sample Star" }), "Change the horse to Sample Star");
  assert.equal(officeAsk({ kind: "refund", from_name: "Sample Rider", to_name: null }), "Sample Rider asks for a refund");
  assert.equal(askedWords("horse", "done"), "Horse changed.");
  assert.equal(askedWords("horse", "asked"), "Sent to the office.");
  assert.match(askedWords("pass", "asked_no_note"), /without your note/);
  assert.equal(answeredWords("agreed"), "You said yes. The office has to agree too.");
  assert.equal(isRequestKind("pass"), true);
  assert.equal(isRequestKind("money"), false);
});
test("office money: what is left never goes below nothing", () => {
  assert.equal(leftCents({ total_cents: 5000, paid_cents: 1250 }), 3750);
  assert.equal(leftCents({ total_cents: 5000, paid_cents: 9000 }), 0);
  assert.equal(dollarsInput(3750), "37.50");
  assert.equal(isPayHow("check_in"), true);
  assert.equal(isPayHow("refund"), false);
});
