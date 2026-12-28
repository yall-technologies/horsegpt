// What a saved Coggins says on the screens that tell a member whether it is good.   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPapers } from "../../lib/events-core.ts";
import { shotsFor } from "../../lib/shots-view.ts";
import { paperState } from "../../src/features/my-horses/domain/paper-state.ts";
import { cogginsAnswer, whyNotReady, COGGINS_WHY, COGGINS_MISSING, COGGINS_RUN_OUT, COGGINS_LOOK } from "../../src/features/uploads-documents/domain/coggins-answer.ts";

test("only a plain negative answers negative; anything open answers none", () => {
  for (const said of ["Negative", "negative", "neg"]) assert.equal(cogginsAnswer(said), "negative", said);
  for (const said of ["Positive", "positive"]) assert.equal(cogginsAnswer(said), "positive", said);
  for (const said of [undefined, null, "", "Pending", "Not shown", "unknown", 1, true, {}]) assert.equal(cogginsAnswer(said), "none", String(said));
});

test("the answer covers the whole result: anything beside a plain negative leaves it open", () => {
  for (const said of ["Negative.", " negative ", "Negative (AGID)", "Coggins: negative", "Negative for EIA antibodies", "Non-reactive", "Unreactive"]) assert.equal(cogginsAnswer(said), "negative", said);
  for (const said of ["Negative sample 7", "Sample 7: negative"]) assert.equal(cogginsAnswer(said), "none", said);
  const long = "negative ".repeat(2000);
  const start = performance.now();
  assert.equal(cogginsAnswer(`${long}x`), "none");
  assert.ok(performance.now() - start < 1000, "a very long result is judged at once");
});

test("an event's papers check: valid only with a negative answer, and the newest paper decides", () => {
  const paper = (answer, occurredOn = "2026-05-01") => ({ kind: "coggins", occurredOn, expiresOn: null, answer });
  const state = (...papers) => checkPapers(papers, "2026-06-01", "2026-06-02").find((c) => c.kind === "coggins").state;
  assert.equal(state(paper("negative")), "valid");
  assert.equal(state(paper("none")), "no_result");
  assert.equal(state(paper(undefined)), "no_result");
  assert.equal(state(paper("positive")), "positive");
  assert.equal(state(paper("positive", "2024-05-01")), "positive");
  assert.equal(state(paper("none", "2024-05-01")), "expires_before");
  assert.equal(state(paper("positive"), paper("none", "2026-05-20")), "no_result");
  assert.equal(state(paper("negative"), paper("none", "2026-05-20")), "no_result");
  assert.equal(state(), "missing");
  assert.equal(checkPapers([{ kind: "health_certificate", occurredOn: "2026-05-20", expiresOn: null }], "2026-06-01", null)[1].state, "valid");
});

test("a passport's papers line never says current without a negative answer", () => {
  const words = (answer, expiresOn = "2027-01-01") => paperState({ expiresOn, answer }, "2026-06-01", 30).words;
  assert.equal(words("negative"), "Current");
  assert.equal(words("none"), "No negative result saved");
  assert.equal(words("none", null), "No negative result saved");
  assert.equal(words("positive"), "Positive, call your vet");
  assert.equal(words("none", "2026-01-01"), "Expired");
  assert.equal(words(undefined), "Current", "a health certificate has no result");
});

test("the shots page is handed the newest Coggins' result", () => {
  const rec = (on, result) => ({ horseId: "h1", kind: "coggins", on, title: null, details: result ? { result } : {} });
  assert.equal(shotsFor("h1", [rec("2026-03-01", "Negative")], "2026-06-01").coggins.result, "Negative");
  assert.equal(shotsFor("h1", [rec("2026-03-01", "Positive"), rec("2026-04-01")], "2026-06-01").coggins.result, undefined);
});

test("a horse that isn't ready gets the reason and the next step", () => {
  const why = (answer, goodUntil = "2027-01-01") => whyNotReady({ answer, goodUntil }, "2026-06-01");
  assert.equal(whyNotReady(null, "2026-06-01"), COGGINS_MISSING);
  assert.equal(why("none"), COGGINS_WHY.none);
  assert.equal(why("positive"), COGGINS_WHY.positive);
  assert.equal(why("negative", "2026-05-31"), COGGINS_RUN_OUT);
  assert.equal(why("negative"), COGGINS_LOOK);
});
