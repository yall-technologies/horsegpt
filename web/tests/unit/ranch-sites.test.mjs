// Ranch websites: reading an old web page, and an owner's own web address.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readHtml } from "../../src/features/yallsify/domain/read-html.ts";
import { ownAddress, ownAddressStep, proofName } from "../../src/features/yallsify/domain/own-address.ts";
import { readBlocks } from "../../src/features/yallsify/domain/read-blocks.ts";
import { cameFrom, isBot } from "../../src/features/yallsify/domain/came-from.ts";

const MAX_PARTS = 20;
const PAGE = `<!doctype html><html><head><title>Old</title><style>h1{}</style></head><body>
<nav><ul><li>Home</li><li>Prices</li></ul></nav><!-- hidden <h1>no</h1> -->
<h1>About <em>us</em></h1><p>We board horses &amp; teach.</p><p>Open all year.</p>
<script>document.write("<h2>evil</h2>")</script>
<H2>Prices</H2><ul><li>Full board &#36;500</li><li>Pasture&nbsp;$250</li></ul>
<h2>Nothing here</h2><form><p>Name</p></form>
<a href="tel:+15555550100">Call</a> <a href="mailto:barn@example.test?subject=Hi">Write</a><footer>Copyright</footer></body></html>`;

test("an old page becomes parts: headings, words, no menus, code or forms", () => {
  const got = readHtml(PAGE, MAX_PARTS);
  assert.deepEqual(got.parts.slice(0, 2), [{ title: "About us", body: "We board horses & teach.\nOpen all year." }, { title: "Prices", body: "Full board $500\nPasture $250" }]);
  assert.equal(JSON.stringify(got).match(/evil|Copyright|Home|hidden|Name/), null);
  assert.equal(got.phone, "+15555550100");
  assert.equal(got.email, "barn@example.test");
});
test("a page without headings is one part, and only so many parts come in", () => {
  assert.deepEqual(readHtml("<div>Hello<br>there</div>", MAX_PARTS).parts, [{ title: "", body: "Hello\nthere" }]);
  assert.equal(readHtml("<h2>a</h2><p>b</p>".repeat(50), 3).parts.length, 3);
});
test("a phone and email come only from a real link, written plainly, or not at all", () => {
  const got = (links) => { const { phone, email } = readHtml(`<p>Words</p>${links}`, MAX_PARTS); return [phone, email]; };
  assert.deepEqual(got(`<a href="tel:%28555%29%20555-0100">Call</a><a href='mailto:barn%40example.test?subject=Hi'>Write</a>`), ["(555) 555-0100", "barn@example.test"]);
  assert.deepEqual(got(`<a title="it's here" class=x href = tel:+15555550100>Call</a>`), ["+15555550100", null]);
  assert.deepEqual(got(`<a data-x="href='tel:5555550100'" href="/call">Call</a><a data-href="mailto:no@example.test">x</a>`), [null, null], "not the link itself");
  assert.deepEqual(got(`<a href="tel:%E0%A4%A">Bad</a><a href="tel:${"5".repeat(40)}">Long</a><a href="mailto:nobody">Short</a><a href="tel:555 0100">Good</a>`), ["555 0100", null], "bad ones are passed over");
  const start = Date.now();
  readHtml(`<a ${"x = ".repeat(100_000)}>`.repeat(3) + "<a href=' ".repeat(50_000), MAX_PARTS);
  assert.ok(Date.now() - start < 3000);
});
test("broken and hostile pages end quickly and never throw", () => {
  for (const bad of ["", "<", "<h1", "<script>", "<!--", "&constructor; &toString;", "&#xffffffff;", "<h1>x".repeat(1000), "İ<SCRIPT>x</SCRIPT>ok"]) assert.ok(readHtml(bad, MAX_PARTS));
  const start = Date.now();
  readHtml("<script ".repeat(200_000), MAX_PARTS);
  readHtml("<nav>".repeat(200_000), MAX_PARTS);
  assert.ok(Date.now() - start < 3000);
  assert.deepEqual(readHtml("İ<SCRIPT>x</SCRIPT>ok", MAX_PARTS).parts, [{ title: "", body: "İok" }]);
});
test("an own address is tidied, and other text is refused", () => {
  assert.equal(ownAddress(" https://WWW.Your-Ranch.com/about?x=1 "), "your-ranch.com");
  for (const bad of ["", "ranch", "127.0.0.1", "a b.com", "-x.com", "localhost:3000"]) assert.equal(ownAddress(bad), null, bad);
  assert.equal(proofName("your-ranch.com"), "_horsegpt.your-ranch.com");
});
test("an own address opens the website and nothing else", () => {
  assert.equal(ownAddressStep(null, "/"), null);
  assert.equal(ownAddressStep("oak-hill", "/api/chat"), null);
  assert.deepEqual(ownAddressStep("oak-hill", "/"), { show: "/sites/oak-hill" });
  assert.deepEqual(ownAddressStep("oak-hill", "/sign-in"), { go: "https://horsegpt.com/sign-in" });
});
test("parts typed in the form keep their order and drop the empty ones", () => {
  const f = new FormData();
  for (const [t, b] of [["A", "one\r\ntwo"], ["", ""], ["", "words"]]) { f.append("block_title", t); f.append("block_body", b); }
  assert.deepEqual(readBlocks(f), [{ title: "A", body: "one\ntwo" }, { title: "", body: "words" }]);
});
test("how a visitor got here", () => {
  assert.equal(cameFrom("code", null), "code");
  assert.equal(cameFrom(undefined, "https://www.google.com/"), "search");
  assert.equal(cameFrom("made-up", "https://m.facebook.com/x"), "social");
  assert.equal(cameFrom(undefined, "not an address"), "link");
  assert.equal(isBot(null), true);
});
