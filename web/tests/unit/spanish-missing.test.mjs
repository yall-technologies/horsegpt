// A new English line on a screen needs its Spanish in es-ui.json or es-phrases.json. This count can only go down.
import { test } from "node:test";
import assert from "node:assert/strict";
import { missingSpanish, wordsIn } from "../../scripts/spanish-missing.mjs";

// What is left: connecting words that change with the sentence ("with", "on"), units, sample names, and technical screens.
const STILL_MISSING = 105;

test("no screen gains an English line without its Spanish", () => {
  const { read, missing } = missingSpanish();
  assert.ok(read > 10_000, `only ${read} lines were read, so the search itself is broken`);
  const list = [...missing].map(([said, place]) => `${place}  ${said}`).join("\n");
  assert.ok(missing.size <= STILL_MISSING, `${missing.size} lines have no Spanish, ${STILL_MISSING} allowed. Add the new one to es-ui.json:\n${list}`);
  assert.equal(missing.size, STILL_MISSING, `Good, fewer are missing. Lower STILL_MISSING to ${missing.size}.`);
});

test("text, labels, choices and lists are all read, and marked or coded words are not", () => {
  const screen = `const tabs = [{ label: "Feed list", href: "/feed" }];
    export const X = ({ n }) => <div className="grid gap-2" title="Whole barn">
      Good &amp; ready <button aria-label={n ? "Hide it" : "Show it"}>{n > 1 ? "horses" : "horse"}</button>
      <p data-no-translate>Blue Moon</p>{"Saved"} 12 <a href="/x">HAY</a></div>;`;
  assert.deepEqual(wordsIn("x.tsx", screen).map((w) => w.said).sort(),
    ["Feed list", "Good & ready", "Hide it", "Saved", "Show it", "Whole barn", "horse", "horses"].sort());
});
