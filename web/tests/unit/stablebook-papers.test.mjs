// HorseGPT papers and DNA tests: codes, refusals in plain words, stages and prices.
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { breedWords, isBreedPapers, paperCode, paperPage, paperRefused, parentWords, showCode } from "../../src/features/stablebook/domain/papers.ts";
import { centsOf, isOpenOrder, isResult, labKey, resultWords, stageOf } from "../../src/features/stablebook/domain/dna-order.ts";

const CODE = "0123456789ABCDEF";
const order = (over) => ({ status: "quoted", sent_on: null, result: null, stopped_at: null, ...over });

test("a code is read with dashes, spaces and small letters", () => {
  assert.equal(paperCode("0123-4567-89ab-cdef"), CODE);
  assert.equal(paperCode(" 0123 4567 89AB CDEF "), CODE);
  assert.equal(showCode(CODE), "0123-4567-89AB-CDEF");
  assert.equal(paperPage(CODE), "/paper/0123-4567-89AB-CDEF");
});

test("a bad code is refused", () => {
  for (const bad of ["", "0123", `${CODE}0`, "0123-4567-89AB-CDEG", null, 5]) assert.equal(paperCode(bad), null, String(bad));
});

test("breed papers and parentage words", () => {
  assert.equal(isBreedPapers("never_signed"), true);
  assert.equal(isBreedPapers("x"), false);
  assert.equal(breedWords("lost"), "The breed papers are lost");
  assert.match(parentWords(false), /not checked by DNA/);
  assert.match(parentWords(true), /checked by a DNA lab/);
});

test("the database's refusals come out in plain words", () => {
  assert.equal(paperRefused("HG_NEED: sex,color,foaled"), "Fill in the horse’s sex, color, year foaled first, under Edit horse.");
  assert.equal(paperRefused("HG_LIMIT: 20"), "You can make papers 20 times a day. Try again tomorrow.");
  assert.equal(paperRefused("HG_OFF: papers are switched off"), "This is switched off right now.");
  assert.equal(paperRefused("HG_ALREADY: a test is already open"), "This horse already has a test open.");
  assert.match(paperRefused("HG_STEP: that step is not open now"), /already changed/);
  assert.equal(paperRefused("Only an owner can make papers"), "Only an owner or someone with full rights to this horse can do this.");
  assert.match(paperRefused("boom"), /didn’t save/);
});

test("where a DNA test stands", () => {
  assert.equal(stageOf(order({})), "asked");
  assert.equal(stageOf(order({ status: "ordered" })), "arranged");
  assert.equal(stageOf(order({ status: "ordered", sent_on: "2026-01-02" })), "mailed");
  assert.equal(stageOf(order({ status: "papers_ready", result: "match" })), "result");
  assert.equal(stageOf(order({ result: "match", stopped_at: "2026-01-03" })), "stopped");
  assert.equal(isOpenOrder(order({})), true);
  assert.equal(isOpenOrder(order({ stopped_at: "2026-01-03" })), false);
  assert.equal(isResult("sire_no"), true);
  assert.equal(isResult("yes"), false);
  assert.equal(resultWords("dam_no"), "The dam does not match");
});

test("prices and lab names as an admin types them", () => {
  assert.equal(centsOf("45"), 4500);
  assert.equal(centsOf("$45.50"), 4550);
  assert.equal(centsOf("1,200"), 120000);
  for (const bad of ["", "free", "-4", "4.505"]) assert.equal(centsOf(bad), null, bad);
  assert.equal(labKey("  Sample Lab, Inc. "), "sample_lab_inc");
});
