// The email behind "Email" in Notification settings: the notice's own words, a link inside the app only, and how to turn it off.
import test from "node:test";
import assert from "node:assert/strict";
import { noticeEmail } from "../../src/core/email/core.ts";

const SITE = "https://horsegpt.example";
const make = (over = {}) => noticeEmail({ to: "a@example.test", title: "Dusty's Coggins runs out Jan 20", body: "Add the new test.", link: "/care/1", siteUrl: SITE, ...over });

test("says the notice, links to it and says how to stop", () => {
  const e = make();
  assert.equal(e.subject, "Dusty's Coggins runs out Jan 20");
  for (const part of ["Add the new test.", `${SITE}/care/1`, `${SITE}/notifications/settings`]) assert.ok(e.text.includes(part) && e.html.includes(part), part);
});

test("a link out of the app is never sent", () => {
  for (const link of [null, "//evil.example", "/\\evil.example", "https://evil.example"]) {
    const e = make({ link });
    assert.ok(e.text.includes(`Open it: ${SITE}/notifications\n`) && !e.html.includes("evil"), String(link));
  }
});

test("words a member typed can't add markup or mail headers", () => {
  const e = make({ title: "Hi\r\nBcc: x@example.test", body: "<img src=x>" });
  assert.ok(!/[\r\n]/.test(e.subject) && !e.html.includes("<img"));
  assert.equal(make({ to: "not an address" }), null);
});
