// Spanish words are put on a piece of the page only after React has taken it over, or what the member typed there would be lost.
import { test } from "node:test";
import assert from "node:assert/strict";
import { waitingList, waitsForReact } from "../../src/features/app-shell/domain/waits-for-react.ts";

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

/** A list with a clock the test moves. */
function timed(waits) {
  let at = 0;
  const list = waitingList(15_000, waits, () => at);
  return { ...list, to: (ms) => { at = ms; } };
}
test("a piece React never takes over is let go after the time limit, and looked at no more", () => {
  const el = { isConnected: true }, list = timed(() => true);
  assert.equal(list.later(el), true);
  list.to(15_000);
  assert.deepEqual(list.ready(), []);
  list.to(15_001);
  assert.deepEqual(list.ready(), [el]);
  assert.equal(list.later(el), false, "it went back to waiting");
  assert.equal(list.any(), false, "it is still looked at");
});
test("a piece React takes over in time is ready at once, and one gone from the page is dropped", () => {
  let taken = false;
  const el = { isConnected: true }, gone = { isConnected: true }, list = timed((e) => e === gone || !taken);
  list.later(el); list.later(gone);
  taken = true; gone.isConnected = false;
  assert.deepEqual(list.ready(), [el]);
  assert.equal(list.any(), false);
});
