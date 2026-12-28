// Help article words are drawn as data, so an article can never run anything.
import assert from "node:assert/strict";
import test from "node:test";
import { helpWords, parseHelp, safeHref } from "../../src/core/help/help-text.ts";
import { checkArticle, groupName, slugFrom } from "../../src/features/admin-support/domain/help-article.ts";

const text = (t) => ({ kind: "text", text: t });

test("blank lines make paragraphs and dash lines make a list", () => {
  assert.deepEqual(parseHelp("One\nstill one.\r\n\r\n- first\n- second\nAfter."), [
    { kind: "text", parts: [text("One still one.")] },
    { kind: "list", items: [[text("first")], [text("second")]] },
    { kind: "text", parts: [text("After.")] },
  ]);
  assert.deepEqual(parseHelp("  \n\n"), []);
});

test("bold and allowed links", () => {
  assert.deepEqual(parseHelp("Tap **Send** or [email us](mailto:support@horsegpt.com).")[0].parts, [
    text("Tap "), { kind: "bold", parts: [text("Send")] }, text(" or "),
    { kind: "link", href: "mailto:support@horsegpt.com", text: "email us" }, text("."),
  ]);
  assert.deepEqual(parseHelp("**[Guide](/help/install)**")[0].parts,
    [{ kind: "bold", parts: [{ kind: "link", href: "/help/install", text: "Guide" }] }]);
});

test("a javascript link is refused and only its words stay", () => {
  const parts = parseHelp("[click](javascript:alert(1)) now")[0].parts;
  assert.deepEqual(parts, [text("click"), text(" now")]);
  for (const bad of ["javascript:alert(1)", "JavaScript:x", "data:text/html,x", "http://x.test", "//x.test", "/\\x.test", "vbscript:x", ""])
    assert.equal(safeHref(bad), false, bad);
  for (const good of ["/chat", "https://horsegpt.com", "mailto:support@horsegpt.com"]) assert.ok(safeHref(good), good);
});

test("markup in an article stays as words", () => {
  assert.deepEqual(parseHelp("<img src=x onerror=alert(1)>")[0].parts, [text("<img src=x onerror=alert(1)>")]);
  assert.equal(helpWords("Open **Chat**.\n\n- [one](/a)\n- two"), "Open Chat. one two");
});

test("articles are checked before they are saved", () => {
  const ok = { slug: "sample-article", title: "Sample article", body: "Words", area: "horses", screen_path: "", sort: "100", published: true, search_words: "sample words" };
  assert.equal(checkArticle(ok), null);
  assert.match(checkArticle({ ...ok, area: "nope" }), /group/);
  assert.match(checkArticle({ ...ok, screen_path: "//x.test" }), /screen address/);
  assert.match(checkArticle({ ...ok, sort: "-1" }), /Order/);
  assert.ok(checkArticle({ ...ok, search_words: "x".repeat(301) }));
  assert.equal(slugFrom("My invite link doesn't work!"), "my-invite-link-doesnt-work");
  assert.equal(groupName("phone"), "On your phone");
  assert.equal(groupName("unknown"), "More help");
});
