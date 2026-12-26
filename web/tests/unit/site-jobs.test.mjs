// The site's timed jobs: what a reminder or notice email says, when one is tried again, and when a rule page counts as changed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { noticeEmail, sendWith, worthRetrying } from "../../src/core/email/core.ts";
import { fingerprint, pageWords } from "../../src/features/ingestion/domain/page-fingerprint.ts";

const SITE = "https://horsegpt.com";
const bytes = (s) => new TextEncoder().encode(s);

test("a notice email has the app's own words, opens the right screen and says how to turn it off", () => {
  const e = noticeEmail({ to: "pat@example.com", title: "New <b>message</b>", body: "See you & the mare", path: "/messages/1", siteUrl: SITE });
  assert.equal(e.subject, "New <b>message</b>");
  assert.ok(e.html.includes("New &lt;b&gt;message&lt;/b&gt;") && !e.html.includes("<b>message"));
  assert.ok(e.html.includes(`href="${SITE}/messages/1"`) && e.html.includes(`${SITE}/notifications/settings`));
  assert.ok(e.text.includes("See you & the mare") && e.text.includes(`${SITE}/notifications/settings`));
});

test("a date's reminder email says where to stop that reminder", () => {
  const e = noticeEmail({ to: "pat@example.com", title: "Reminder: Farrier", path: "/reminders", siteUrl: SITE, asked: true });
  assert.ok(e.text.includes(`Change that here: ${SITE}/reminders`) && e.html.includes("Stop or change this reminder"));
  assert.ok(!e.html.includes("/notifications/settings"));
});

test("a link to another site never gets into a notice email", () => {
  for (const path of ["https://evil.example/x", "//evil.example/x", "@evil.example/x"]) {
    assert.ok(!noticeEmail({ to: "pat@example.com", title: "Hi", path, siteUrl: SITE }).html.includes("Open in HorseGPT"), path);
  }
  assert.equal(noticeEmail({ to: "nobody", title: "Hi", siteUrl: SITE }), null);
});

test("an email is tried again when the service is busy, never when it refused the address", async () => {
  const e = noticeEmail({ to: "pat@example.com", title: "Hi", siteUrl: SITE });
  const answer = (status) => sendWith(async () => new Response("no", { status }), { apiKey: "k", from: "a@b.co" }, e);
  for (const status of [429, 500, 503]) assert.equal(worthRetrying(await answer(status)), true, String(status));
  for (const status of [400, 422]) assert.equal(worthRetrying(await answer(status)), false, String(status));
  assert.equal(worthRetrying(await sendWith(async () => { throw new Error("down"); }, { apiKey: "k", from: "a@b.co" }, e)), true);
  assert.equal(worthRetrying({ ok: true, id: "1" }), false);
});

test("a rule page changes with its words or its rule file, not with hidden code", () => {
  const page = (words, file, code) => fingerprint("text/html", bytes(`<script>${code}</script><p>${words}</p><a href="/r/${file}.pdf">Rules</a>`)).hash;
  assert.equal(page("Rule 1", "2026", "a"), page("Rule 1", "2026", "b"));
  assert.notEqual(page("Rule 1", "2026", "a"), page("Rule 2", "2026", "a"));
  assert.notEqual(page("Rule 1", "2026", "a"), page("Rule 1", "2027", "a"));
  assert.deepEqual(pageWords('<a href="/b.pdf">B</a><a href="/a.pdf">A</a>').files, ["/a.pdf", "/b.pdf"]);
  assert.notEqual(fingerprint("application/pdf", bytes("one")).hash, fingerprint("application/pdf", bytes("two")).hash);
});
