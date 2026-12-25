// What the show gate says without signal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { gateAnswer } from "../../lib/offline/gate-words.ts";

const row = (o) => ({ code: "AAAAAAAA", back: "12", who: "Rider A on Horse 1", papers: "Coggins current", in: false, ...o });

test("a back number, a code or a scanned link finds the rider and says it is only saved on the phone", () => {
  for (const raw of ["12", "#12", " aaaaaaaa ", "https://example.test/e/aaaaaaaa-1111-4111-8111-111111111111"]) {
    const a = gateAnswer(raw, [row()]);
    assert.match(a.message, /Rider A on Horse 1\. Papers: Coggins current\. Saved on this phone/, raw);
  }
});

test("a number that isn't on the list is kept and says so; an empty box is not", () => {
  const a = gateAnswer("99", [row(), row({ back: "" })]);
  assert.equal(a.code, "99");
  assert.equal(a.ok, false, "an unknown number must not look like a clean check-in");
  assert.match(a.message, /wasn't on the list/);
  assert.equal(gateAnswer("  ", [row({ back: "" })]), null);
});

test("someone already checked in is called that, and two runs on one number name both", () => {
  assert.match(gateAnswer("12", [row({ in: true })]).message, /already checked in/);
  assert.match(gateAnswer("12", [row(), row({ who: "Rider A on Horse 2" })]).message, /Horse 1, Rider A on Horse 2/);
});
