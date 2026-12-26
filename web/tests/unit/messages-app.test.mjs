// The rules of the Messages screens that need no page: how a chat is laid out, what waits without a signal, and what each answer says.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileKindOf, filePath, fileProblem, secondsText } from "../../src/features/messages/domain/chat-file.ts";
import { coverMessage } from "../../src/features/messages/domain/cover-message.ts";
import { errorText, isFinal, whyClosed } from "../../src/features/messages/domain/error-text.ts";
import { INBOX_TABS, inboxView, tabOf } from "../../src/features/messages/domain/inbox-tabs.ts";
import { layOut, mergeNewest } from "../../src/features/messages/domain/lay-out.ts";
import { aboutLink } from "../../src/features/messages/domain/links.ts";
import { addWaiting, dropWaiting, failWaiting, readDraft, readWaiting, saveDraft } from "../../src/features/messages/domain/outbox.ts";
import { namedIn, openTag, textParts } from "../../src/features/messages/domain/text-parts.ts";
import { boxTime, dayName, sameDay } from "../../src/features/messages/domain/when.ts";

const at = (h, m = 0, d = 5) => new Date(2026, 0, d, h, m).toISOString();
const msg = (id, sender, created_at, more = {}) => ({ id, sender, created_at, automatic: false, ...more });
const phone = (full = false) => {
  const held = new Map();
  return { getItem: (k) => held.get(k) ?? null, removeItem: (k) => held.delete(k), setItem: (k, v) => { if (full) throw new Error("full"); held.set(k, v); } };
};
const waiting = (client, body = "hi", from = "me") => ({ from, chat: "c", body, extra: { client }, at: at(8) });

test("messages from one person close together sit as one block; a pause, another person or an automatic reply starts a new one", () => {
  const laid = layOut([msg("1", "a", at(8)), msg("2", "a", at(8, 2)), msg("3", "b", at(8, 3)), msg("4", "b", at(8, 30)), msg("5", "b", at(8, 31), { automatic: true })]);
  assert.deepEqual(laid.map((l) => [l.first, l.last]), [[true, false], [false, true], [true, true], [true, true], [true, true]]);
});

test("a day line shows once, at the first message of each day", () => {
  assert.deepEqual(layOut([msg("1", "a", at(8)), msg("2", "a", at(9)), msg("3", "a", at(8, 0, 6))]).map((l) => l.day), [true, false, true]);
  assert.deepEqual(layOut([]), []);
});

test("loading the newest messages keeps the older ones, and drops one that was deleted", () => {
  const [a, b, c, d] = [msg("a", "x", at(1)), msg("b", "x", at(2)), msg("c", "x", at(3)), msg("d", "x", at(4))];
  assert.deepEqual(mergeNewest([a, b, c], [c, d], false).map((m) => m.id), ["a", "b", "c", "d"]);
  assert.deepEqual(mergeNewest([a, b, c, d], [b, d], false).map((m) => m.id), ["a", "b", "d"]);
  assert.deepEqual(mergeNewest([a, b], [b], true).map((m) => m.id), ["b"], "the oldest message of a short chat goes too");
  assert.deepEqual(mergeNewest([a], [], true), []);
});

test("messages written without a signal wait in order, are never doubled, and keep the reason they failed", () => {
  const s = phone();
  addWaiting(s, waiting("1")); addWaiting(s, waiting("2")); addWaiting(s, waiting("1", "again"));
  assert.deepEqual(readWaiting(s, "me").map((w) => [w.extra.client, w.body]), [["2", "hi"], ["1", "again"]]);
  failWaiting(s, waiting("2"), "too long");
  assert.equal(readWaiting(s, "me")[0].error, "too long");
  dropWaiting(s, waiting("2")); dropWaiting(s, waiting("1"));
  assert.deepEqual(readWaiting(s, "me"), []);
});

test("a full phone or a broken list never stops a message", () => {
  assert.equal(addWaiting(phone(true), waiting("1")).length, 1);
  const s = phone();
  s.setItem("hg.messages.waiting.me", "{broken");
  assert.deepEqual(readWaiting(s, "me"), []);
  s.setItem("hg.messages.waiting.me", '[{"chat":1},null,"x"]');
  assert.deepEqual(readWaiting(s, "me"), []);
});

test("two people on one phone never see or send each other's words", () => {
  const s = phone();
  addWaiting(s, waiting("1", "from me")); addWaiting(s, waiting("2", "from you", "you"));
  assert.deepEqual([readWaiting(s, "me"), readWaiting(s, "you")].map((l) => l.map((w) => w.body)), [["from me"], ["from you"]]);
  s.setItem("hg.messages.waiting.you", s.getItem("hg.messages.waiting.me"));
  assert.deepEqual(readWaiting(s, "you"), [], "a line written by someone else counts for nothing");
  saveDraft(s, "me", "barn", "half a sentence");
  assert.equal(readDraft(s, "you", "barn"), "");
  assert.equal(readDraft(s, "me", "barn"), "half a sentence");
});

test("covering reaches every part somebody typed, and leaves the rest alone", () => {
  const clean = (t) => t.replace(/555-0100/g, "[covered]");
  const m = { body: "call 555-0100", reply: { id: "r", body: "555-0100" }, card: { kind: "poll", title: "Call 555-0100?", options: ["Yes 555-0100", "No"], link: "/events/555-0100" }, attachments: [{ kind: "file", path: "c/555-0100.pdf", name: "555-0100.pdf", alt: "sign says 555-0100" }] };
  const out = coverMessage(m, clean);
  assert.deepEqual([out.body, out.reply.body, out.card.title, out.card.options, out.attachments[0].name, out.attachments[0].alt],
    ["call [covered]", "[covered]", "Call [covered]?", ["Yes [covered]", "No"], "[covered].pdf", "sign says [covered]"]);
  assert.deepEqual([out.card.link, out.attachments[0].path], ["/events/555-0100", "c/555-0100.pdf"]);
  assert.deepEqual(coverMessage({ body: null, reply: null, card: null, attachments: [] }, clean), { body: null, reply: null, card: null, attachments: [] });
});

test("a half-written message is kept for its own chat, and an empty one is forgotten", () => {
  const s = phone();
  saveDraft(s, "me", "one", "see you at");
  assert.equal(readDraft(s, "me", "one"), "see you at");
  assert.equal(readDraft(s, "me", "two"), "");
  saveDraft(s, "me", "one", "  ");
  assert.equal(readDraft(s, "me", "one"), "");
});

test("only web links can be tapped, and the end of a sentence is not part of one", () => {
  assert.deepEqual(textParts("See https://example.com/a?b=1. Ok"), [{ text: "See " }, { text: "https://example.com/a?b=1", href: "https://example.com/a?b=1" }, { text: ". Ok" }]);
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "<b>hi</b>"]) assert.deepEqual(textParts(bad), [{ text: bad }]);
  assert.deepEqual(textParts(""), []);
});

test("naming people: the longer name wins, and nobody is named by accident", () => {
  const people = [{ user_id: "1", name: "Sam" }, { user_id: "2", name: "Sam Lee" }];
  assert.deepEqual(namedIn("hi @Sam Lee", people), ["2"]);
  assert.deepEqual(namedIn("hi @sam and @sam lee", people), ["2", "1"]);
  assert.deepEqual(namedIn("hi Sam", people), []);
  assert.equal(openTag("hello @Sa"), "Sa");
  assert.equal(openTag("mail a@b"), null);
});

test("each refusal says what to do, with the number set in Admin", () => {
  assert.match(errorText("HG_TOO_LONG: 2000"), /under 2000 letters/);
  assert.match(errorText("HG_PIN_LIMIT:5"), /up to 5/);
  assert.match(errorText("fetch failed"), /Check your signal/);
  assert.equal(isFinal("HG_TOO_LONG:2000"), true);
  assert.equal(isFinal("fetch failed"), false, "a lost signal is tried again");
  assert.equal(whyClosed("ok"), null);
  for (const code of ["youth_rule", "parent_off", "request_wait", "not_member", "anything"]) assert.ok(whyClosed(code));
});

test("files: only what a chat can show, under the size limit, in the chat's own folder", () => {
  assert.deepEqual(["image/heic", "video/mp4", "audio/webm", "application/pdf", "text/html", "image"].map(fileKindOf), ["photo", "video", "voice", "file", null, null]);
  assert.equal(fileProblem({ type: "image/png", size: 1_048_576 }, 1), null);
  assert.match(fileProblem({ type: "image/png", size: 1_048_577 }, 1), /over 1 MB/);
  assert.match(fileProblem({ type: "application/x-sh", size: 1 }, 1), /photo, a video/);
  assert.equal(filePath("chat", "me", "../../x y.png", "id"), "chat/me/id-..-..-x-y.png");
  assert.equal(secondsText(65.4), "1:05");
});

test("the inbox opens on chats, and an unknown tab goes there too", () => {
  assert.equal(tabOf("nope"), "chats");
  assert.deepEqual(INBOX_TABS.map((t) => inboxView(t.key).box), ["main", "main", "main", "requests", "main", "archived"]);
  assert.deepEqual([inboxView("groups").kind, inboxView("pages").kind, inboxView("chats").kind], ["group", "page", null]);
});

test("dates read the way people say them, and links go to the right page", () => {
  const now = new Date(2026, 0, 5, 12);
  assert.deepEqual([dayName(at(1), now), dayName(at(23, 0, 4), now), dayName(at(8, 0, 1), now)], ["Today", "Yesterday", "Thursday, January 1"]);
  assert.equal(sameDay(at(0), at(23, 59)), true);
  assert.equal(boxTime(new Date(2026, 2, 4, 5, 6)), "2026-03-04T05:06");
  assert.equal(aboutLink({ kind: "direct", link: null, my_page: false }, "sam"), "/members/sam");
  assert.equal(aboutLink({ kind: "group", link: "crew", my_page: false }, null), "/groups/crew");
  assert.equal(aboutLink({ kind: "direct", link: null, my_page: false }, null), null);
});
