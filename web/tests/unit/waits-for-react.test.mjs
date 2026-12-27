// Spanish words are put on a piece of the page only after React has taken it over, or what the member typed there would be lost.
import { test } from "node:test";
import assert from "node:assert/strict";
import { waitsForReact } from "../../src/features/app-shell/domain/waits-for-react.ts";

/** Puts nodes beside each other. A text is a comment mark, an object an element. */
function row(...nodes) {
  let before = null;
  return nodes.map((n) => {
    const node = typeof n === "string" ? { nodeType: 8, nodeValue: n } : { nodeType: 1, id: "", hasAttribute: () => false, ...n };
    node.previousSibling = before;
    before = node;
    return node;
  });
}
const TAKEN = { __reactFiber$abc: {} };

test("an element between the marks waits until React has taken it over", () => {
  assert.equal(waitsForReact(row("$", {})[1]), true);
  assert.equal(waitsForReact(row("$?", {}, {})[2]), true);
  assert.equal(waitsForReact(row("$", TAKEN)[1]), false);
});
test("an element outside the marks never waits, such as a map's own buttons", () => {
  assert.equal(waitsForReact(row({})[0]), false);
  assert.equal(waitsForReact(row("$", {}, "/$", {})[3]), false);
});
test("an element after an inner piece still waits for the outer one", () => {
  assert.equal(waitsForReact(row("$", "$", {}, "/$", {})[4]), true);
  assert.equal(waitsForReact(row("$", "$", {}, "/$", "/$", {})[5]), false);
});
test("a piece the server sent that isn't in its place yet waits", () => {
  assert.equal(waitsForReact(row({ id: "S:0", hasAttribute: (a) => a === "hidden" })[0]), true);
});
