// Unit tests for the email sender, password rules and privacy filters.
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { escapeHtml, inviteEmail, receiptEmail, safeLink, sendWith, formatMoney } from "../../src/core/email/core.ts";
import { scrubUrl, scrubEventProps } from "../../src/features/admin-support/domain/analytics-core.ts";
import { scrubSentryEvent } from "../../src/features/admin-support/domain/sentry-options.ts";
import { safeNext, passwordProblem } from "../../src/features/accounts-signin/domain/safe-next.ts";

const SITE = "https://horsegpt.com";

test("invite email: right link, escaped, brand-safe", () => {
  const e = inviteEmail({ to: "pat@example.com", link: `${SITE}/join/AbC123`, siteUrl: SITE });
  assert.ok(e);
  assert.equal(e.subject, "You're invited to HorseGPT");
  assert.ok(e.text.includes(`${SITE}/join/AbC123`));
  assert.ok(e.html.includes(`href="${SITE}/join/AbC123"`));
  for (const body of [e.html, e.text]) assert.ok(!/yalls|kinnon|peck/i.test(body), "no owner or person names");
  assert.ok(e.text.includes("support@horsegpt.com"));
});

test("invite email refuses outside links and bad addresses", () => {
  assert.equal(inviteEmail({ to: "pat@example.com", link: "https://evil.example/join/x", siteUrl: SITE }), null);
  assert.equal(inviteEmail({ to: "pat@example.com", link: "javascript:alert(1)", siteUrl: SITE }), null);
  assert.equal(inviteEmail({ to: "not-an-email", link: `${SITE}/join/x`, siteUrl: SITE }), null);
  assert.equal(safeLink(`${SITE}/join/x`, SITE), `${SITE}/join/x`);
});

test("escapeHtml blocks tags in user text", () => {
  assert.equal(escapeHtml(`<img src=x onerror="a">&'`), "&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;");
  const e = inviteEmail({ to: "a<b>@x.com", link: `${SITE}/join/x`, siteUrl: SITE });
  assert.equal(e, null);
});

test("receipt email: amount, test banner, only Stripe links", () => {
  const r = receiptEmail({ to: "pat@example.com", planName: "Plus", amountCents: 2000, currency: "usd", paidAt: new Date("2026-12-16T00:00:00Z"),
    periodEnd: new Date("2027-01-16T00:00:00Z"), invoiceUrl: "https://invoice.stripe.com/i/abc", testMode: true });
  assert.ok(r);
  assert.equal(r.subject, "[TEST] Your HorseGPT receipt: $20.00");
  assert.ok(r.text.includes("TEST MODE"));
  assert.ok(r.text.includes("Renews on: January 16, 2027"));
  assert.ok(r.html.includes("https://invoice.stripe.com/i/abc"));
  const bad = receiptEmail({ to: "pat@example.com", planName: "Plus", amountCents: 2000, currency: "usd", paidAt: new Date(), invoiceUrl: "https://evil.example/x", testMode: false });
  assert.ok(bad && !bad.html.includes("evil.example") && !bad.subject.startsWith("[TEST]"));
  assert.equal(receiptEmail({ to: "pat@example.com", planName: "x", amountCents: 1.5, currency: "usd", paidAt: new Date(), testMode: false }), null);
  assert.equal(formatMoney(2500, "usd"), "$25.00");
});

test("sendWith: posts to Resend with key, idempotency and reply-to; never throws", async () => {
  const calls = [];
  const ok = async (url, init) => { calls.push({ url, init }); return new Response(JSON.stringify({ id: "em_1" }), { status: 200 }); };
  const e = inviteEmail({ to: "pat@example.com", link: `${SITE}/join/x`, siteUrl: SITE });
  const cfg = { apiKey: "re_test", from: "HorseGPT <hello@updates.horsegpt.com>", replyTo: "support@horsegpt.com" };
  assert.deepEqual(await sendWith(ok, cfg, e, "invite-1"), { ok: true, id: "em_1" });
  assert.equal(calls[0].url, "https://api.resend.com/emails");
  assert.equal(calls[0].init.headers.Authorization, "Bearer re_test");
  assert.equal(calls[0].init.headers["Idempotency-Key"], "invite-1");
  const body = JSON.parse(calls[0].init.body);
  assert.deepEqual(body.to, ["pat@example.com"]);
  assert.equal(body.reply_to, "support@horsegpt.com");
  assert.equal(body.from, cfg.from);

  assert.deepEqual(await sendWith(ok, {}, e), { ok: false, reason: "not_configured" });
  assert.deepEqual(await sendWith(async () => new Response("no", { status: 422 }), cfg, e), { ok: false, reason: "rejected" });
  assert.deepEqual(await sendWith(async () => { throw new Error("down"); }, cfg, e), { ok: false, reason: "network" });
});

test("scrubUrl removes invite and auth codes", () => {
  assert.equal(scrubUrl("https://horsegpt.com/join/AbC123?x=1"), "https://horsegpt.com/join/[code]?x=1");
  assert.equal(scrubUrl("/join/AbC123"), "/join/[code]");
  assert.equal(scrubUrl("https://horsegpt.com/auth/callback?code=s3cret&next=/reset-password"),
    "https://horsegpt.com/auth/callback?code=%5Bremoved%5D&next=%5Bremoved%5D");
  assert.equal(scrubUrl("https://horsegpt.com/x#access_token=abc"), "https://horsegpt.com/x#[removed]");
  assert.equal(scrubUrl("https://horsegpt.com/chat"), "https://horsegpt.com/chat");
  const p = scrubEventProps({ $current_url: "https://horsegpt.com/join/zz", $pathname: "/join/zz", other: 1 });
  assert.equal(p.$current_url, "https://horsegpt.com/join/[code]");
  assert.equal(p.$pathname, "/join/[code]");
  assert.equal(p.other, 1);
});

test("Sentry events lose personal data", () => {
  const ev = scrubSentryEvent({ request: { url: "https://horsegpt.com/join/zz", cookies: { a: 1 }, headers: { b: 1 }, data: "pw" }, user: { ip_address: "1.2.3.4" },
    breadcrumbs: [{ data: { url: "/join/qq", to: "/auth/callback?code=x" } }] });
  assert.equal(ev.request.url, "https://horsegpt.com/join/[code]");
  assert.equal(ev.request.cookies, undefined);
  assert.equal(ev.request.headers, undefined);
  assert.equal(ev.request.data, undefined);
  assert.equal(ev.user, undefined);
  assert.equal(ev.breadcrumbs[0].data.url, "/join/[code]");
  assert.ok(!ev.breadcrumbs[0].data.to.includes("code=x"));
});

test("safeNext keeps people on this site; password rules", () => {
  assert.equal(safeNext("/reset-password"), "/reset-password");
  assert.equal(safeNext("//evil.com"), "/chat");
  assert.equal(safeNext("/\\evil.com"), "/chat");
  assert.equal(safeNext("https://evil.com"), "/chat");
  assert.equal(passwordProblem("short", "short"), "Use at least 10 characters.");
  assert.equal(passwordProblem("          ", "          "), "Use at least 10 characters.");
  assert.equal(passwordProblem("longenough1", "longenough2"), "The two passwords don't match.");
  assert.equal(passwordProblem("longenough1", "longenough1"), null);
});
