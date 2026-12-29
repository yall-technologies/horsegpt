// The message interface: email, texts and phone alerts, each against today's real provider and a pretend second one.
// Nothing leaves the machine: the web calls are answered here.   node --test tests/unit/notification-provider.test.mjs
import "web-push"; // before the harness, whose paths are only for the app's own files
import "./harness/app-modules.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createECDH, randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import https from "node:https";
import { pretendMessages } from "./fixtures/message-services.mjs";
const { resendEmail } = await import("../../src/core/notify/resend-email.ts");
const { supabaseText } = await import("../../src/core/notify/supabase-text.ts");
const { webPushAlert } = await import("../../src/core/notify/web-push-alert.ts");
const { notifier } = await import("../../src/core/notify/notifier.ts");
const { worthRetrying } = await import("../../src/core/email/core.ts");
const { pushOutcome } = await import("../../src/features/app-shell/domain/push-message.ts");

const MAIL = { to: "pat@example.com", subject: "Hi", html: "<p>Hi</p>", text: "Hi", tag: "notice" };

/** The email service, made up: remembers repeat keys the way Resend does. */
function realEmail() {
  Object.assign(process.env, { RESEND_API_KEY: "re_test", EMAIL_FROM: "HorseGPT <hi@example.com>" });
  const box = [], keys = new Set();
  let down = false;
  globalThis.fetch = async (url, init) => {
    if (down) throw new Error("no signal");
    assert.equal(init.headers.Authorization, "Bearer re_test");
    if (url.endsWith("/domains")) return Response.json({ data: [] });
    assert.equal(url, "https://api.resend.com/emails");
    const key = init.headers["Idempotency-Key"];
    if (!keys.has(key)) box.push(JSON.parse(init.body));
    keys.add(key);
    return Response.json({ id: `re-${key}` });
  };
  return { provider: resendEmail, sent: () => box.map((m) => ({ to: [m.to].flat()[0], subject: m.subject, html: m.html, text: m.text })), goDown: () => { down = true; } };
}
const pretendEmail = () => { const p = pretendMessages(); return { provider: p.email, sent: () => p.box.email.map(({ tag: _, ...m }) => m), goDown: p.goDown }; };

for (const [name, start] of [["Resend", realEmail], ["a pretend second service", pretendEmail]]) {
  test(`email by ${name}: carries the words as they are, once for each key, and a failure is an answer`, async () => {
    const s = start();
    assert.equal(s.provider.ready(), true);
    assert.equal((await s.provider.check()).status, 200);
    assert.equal((await s.provider.send(MAIL, "notice-1")).ok, true);
    assert.equal((await s.provider.send(MAIL, "notice-1")).ok, true);
    const { tag: _, ...words } = MAIL;
    assert.deepEqual(s.sent(), [words], "the second try of the same one is not a second email");
    assert.deepEqual(await s.provider.send({ ...MAIL, to: "nobody" }, "x"), { ok: false, reason: "bad_address" });
    s.goDown();
    const lost = await s.provider.send(MAIL, "notice-2");
    assert.equal(lost.ok, false);
    assert.equal(worthRetrying(lost), true, "it stays waiting for the next round");
  });
}

test("email by Resend: without its settings nothing is sent and nothing breaks", async () => {
  delete process.env.RESEND_API_KEY;
  globalThis.fetch = () => assert.fail("asked without a key");
  assert.equal(resendEmail.ready(), false);
  assert.deepEqual(await resendEmail.send(MAIL, "k"), { ok: false, reason: "not_configured" });
  assert.deepEqual(await resendEmail.check(), { status: 0 });
});

function realText() {
  const asked = [];
  let error = null;
  const say = (what) => async (o) => { asked.push([what, o]); return { data: {}, error }; };
  const by = { auth: { signInWithOtp: say("otp"), resend: say("resend"), updateUser: say("update") } };
  return { provider: supabaseText, by, asked, count: () => asked.length, goDown: () => { error = { message: "too many texts", status: 429 }; } };
}
const pretendText = () => { const p = pretendMessages(); return { provider: p.text, by: null, count: () => p.box.text.length, goDown: p.goDown }; };

for (const [name, start] of [["Supabase", realText], ["a pretend second service", pretendText]]) {
  test(`texts by ${name}: every kind of code goes out once, and a refusal keeps its reason`, async () => {
    const s = start(), phone = "+18175550100";
    for (const why of ["sign_in", "join_again", "new_number"]) assert.equal((await s.provider.send({ why, phone, by: s.by })).error, null);
    assert.equal((await s.provider.send({ why: "join", phone, by: s.by, about: { age_group: "13_17" } })).error, null);
    assert.equal(s.count(), 4);
    s.goDown();
    assert.equal((await s.provider.send({ why: "sign_in", phone, by: s.by })).error.status, 429);
  });
}

test("texts by Supabase: the same calls as before, and signing in never makes an account", async () => {
  const s = realText(), phone = "+18175550100", about = { invite_code: "abc", age_group: "13_17" };
  for (const m of [{ why: "sign_in" }, { why: "join", about }, { why: "join_again" }, { why: "new_number" }]) await supabaseText.send({ ...m, phone, by: s.by });
  assert.deepEqual(s.asked, [
    ["otp", { phone, options: { shouldCreateUser: false } }], ["otp", { phone, options: { shouldCreateUser: true, data: about } }],
    ["resend", { type: "sms", phone }], ["update", { phone }],
  ]);
});

/** The phone maker's service, made up: web-push does its real locking and signing, and its web call ends here. */
function realAlert() {
  const box = [];
  let status = 201;
  https.request = (options, done) => {
    const req = new EventEmitter(), parts = [];
    return Object.assign(req, {
      write: (b) => parts.push(Buffer.from(b)), setTimeout() {}, destroy() {},
      end() {
        if (!status) { req.emit("error", new Error("no signal")); return; }
        box.push({ to: `https://${options.hostname}${options.path}`, body: Buffer.concat(parts).toString("latin1"), headers: options.headers });
        const res = Object.assign(new EventEmitter(), { statusCode: status, headers: {} });
        done(res); res.emit("data", ""); res.emit("end");
      },
    });
  };
  return { provider: webPushAlert, box, goDown: () => { status = 0; }, answer: (n) => { status = n; } };
}
const pretendAlert = () => { const p = pretendMessages(); return { provider: p.alert, box: p.box.alert, goDown: p.goDown }; };
const phone = () => {
  const lock = createECDH("prime256v1"); lock.generateKeys();
  return { endpoint: "https://fcm.googleapis.com/fcm/send/1", p256dh: lock.getPublicKey("base64url"), auth: randomBytes(16).toString("base64url") };
};

for (const [name, start] of [["web push", realAlert], ["a pretend second service", pretendAlert]]) {
  test(`phone alerts by ${name}: one alert to one phone, and no answer means try again`, async () => {
    const s = start(), keys = s.provider.makeKeys();
    assert.ok(keys.public_key && keys.private_key);
    const alert = { to: phone(), words: JSON.stringify({ title: "Vet at 3" }), keys };
    assert.equal(pushOutcome((await s.provider.send(alert)).status), "sent");
    assert.deepEqual(s.box.map((b) => b.to), ["https://fcm.googleapis.com/fcm/send/1"]);
    s.goDown();
    assert.equal(pushOutcome((await s.provider.send(alert)).status), "retry");
  });
}

test("phone alerts by web push: only that phone can read it, and a phone that's gone is told apart", async () => {
  const s = realAlert(), alert = { to: phone(), words: "Vet at 3", keys: webPushAlert.makeKeys() };
  await webPushAlert.send(alert);
  assert.ok(!s.box[0].body.includes("Vet at 3"));
  assert.equal(String(s.box[0].headers.TTL), "3600");
  s.answer(410);
  assert.equal(pushOutcome((await webPushAlert.send(alert)).status), "gone");
});

test("the settings pick the service by name, and a wrong name stops it", () => {
  const n = notifier();
  assert.deepEqual([n.email.name, n.text.name, n.alert.name], ["resend", "supabase", "web-push"]);
  for (const setting of ["EMAIL_PROVIDER", "TEXT_PROVIDER", "ALERT_PROVIDER"]) {
    process.env[setting] = "elsewhere";
    try { assert.throws(notifier, new RegExp(`${setting}.*elsewhere`)); } finally { delete process.env[setting]; }
  }
});

test("no code goes around the message interface", () => {
  const found = (pattern) => {
    try {
      return execFileSync("git", ["grep", "--untracked", "-lE", pattern, "--", "app", "components", "lib", "src"], { cwd: new URL("../../", import.meta.url), encoding: "utf8" }).trim().split("\n");
    } catch { return []; }
  };
  assert.deepEqual(found("fetch.*api\\.resend\\.com|sendWith\\("), ["src/core/email/core.ts", "src/core/notify/resend-email.ts"]);
  assert.deepEqual(found("from \"web-push\""), ["src/core/notify/web-push-alert.ts"]);
  assert.deepEqual(found("signInWithOtp\\(|resend\\(\\{ type: \"sms\"|updateUser\\(\\{ phone"), ["src/core/notify/supabase-text.ts", "src/core/notify/types.ts"]);
});
