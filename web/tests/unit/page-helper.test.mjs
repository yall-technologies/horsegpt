// The small AI helper on every page: which page list it shows, and that every action it promises is a real agent action.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { helpFor, pageNote, PAGE_HELP, ACTION_WORDS } from "../../src/features/chat-ai/domain/page-helper.ts";

test("pages pick the longest matching entry", () => {
  assert.equal(helpFor("/calendar").label, "Calendar");
  assert.equal(helpFor("/horses/abc").label, "Horses");
  assert.equal(helpFor("/horse/x/y").label, "Horses and people");
  assert.equal(helpFor("/barn/feed").label, "Barn care");
  assert.equal(helpFor("/something-new").label, "This page");
});
test("no helper on chat, admin, account, settings", () => {
  for (const p of ["/chat", "/chat/123", "/admin", "/admin/x", "/account", "/settings"]) assert.equal(helpFor(p), null);
});
test("every promised action is listed in the agent actions index", () => {
  const src = readFileSync(new URL("../../src/features/chat-ai/config/agent-actions/index.ts", import.meta.url), "utf8");
  for (const k of Object.keys(ACTION_WORDS)) assert.match(src, new RegExp(`\\n  ${k}: [a-zA-Z]+Action,`), k);
  for (const h of PAGE_HELP) { assert.ok(h.tries.length >= 1, h.label); for (const k of h.do) assert.ok(ACTION_WORDS[k], k); }
});
test("the chat note names the page and what it can do", () => {
  const n = pageNote("/calendar");
  assert.match(n, /Calendar/);
  assert.match(n, /move_calendar_item/);
  assert.equal(pageNote("/admin"), "");
});
