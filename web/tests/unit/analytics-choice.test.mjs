import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { cookieDomains, isLeftover } from "../../src/features/admin-support/domain/forget-analytics.ts";

let calls = [];
const store = new Map();
let blocked = false;
let full = false;
globalThis.localStorage = {
  getItem: (k) => { if (blocked) throw new Error("blocked"); return store.get(k) ?? null; },
  setItem: (k, v) => { if (blocked || full) throw new Error("blocked"); store.set(k, v); },
  removeItem: (k) => { if (blocked) throw new Error("blocked"); store.delete(k); },
};
const tabs = new Set();
globalThis.window = { addEventListener: (_, fn) => tabs.add(fn), removeEventListener: (_, fn) => tabs.delete(fn) };
const { analyticsAllowed, analyticsChoice, answerCanBeKept, browserSaysNo, onAnalyticsChoice, saveAnalyticsChoice } = await import("../../src/core/privacy/analytics-choice.ts");
beforeEach(() => { store.clear(); blocked = full = false; saveAnalyticsChoice("on"); store.clear(); calls = []; });

test("on until the person says no, and the notice's old answers still count", () => {
  assert.equal(analyticsChoice(), null);
  assert.equal(analyticsAllowed(), true);
  store.set("hg-cookie-notice-ok", "0");
  assert.equal(analyticsAllowed(), false);
  store.set("hg-cookie-notice-ok", "1");
  assert.equal(analyticsChoice(), "on");
});

test("everyone listening hears a change here and in another tab, until they stop", () => {
  const stop = onAnalyticsChoice(() => calls.push(analyticsChoice()));
  saveAnalyticsChoice("off");
  store.set("hg-cookie-notice-ok", "1");
  tabs.forEach((fn) => fn({ key: "hg-cookie-notice-ok" }));
  tabs.forEach((fn) => fn({ key: "something-else" }));
  assert.deepEqual(calls, ["off", "on"]);
  stop();
  saveAnalyticsChoice("off");
  assert.equal(calls.length, 2);
  assert.equal(tabs.size, 0);
});

test("a browser that can't keep a no is never counted, before or after an answer", () => {
  for (const how of ["blocked", "full"]) {
    blocked = how === "blocked"; full = how === "full";
    assert.equal(answerCanBeKept(), false, how);
    assert.equal(analyticsAllowed(), false, how);
    for (const pick of ["off", "on"]) {
      saveAnalyticsChoice(pick);
      assert.equal(analyticsChoice(), pick, "the notice still goes away");
      assert.equal(analyticsAllowed(), false, how);
    }
  }
});

test("asking whether an answer can be kept leaves nothing behind", () => {
  assert.equal(answerCanBeKept(), true);
  assert.equal(store.size, 0);
});

test("an earlier yes doesn't outlive a no that couldn't be saved, not even after a reload", async () => {
  saveAnalyticsChoice("on");
  full = true;
  saveAnalyticsChoice("off");
  assert.equal(analyticsAllowed(), false);
  const afterReload = await import("../../src/core/privacy/analytics-choice.ts?reload");
  assert.equal(afterReload.analyticsAllowed(), false);
});

test("a newer answer saved in another tab replaces one held only here", () => {
  const stop = onAnalyticsChoice(() => calls.push(analyticsChoice()));
  full = true;
  saveAnalyticsChoice("off");
  full = false;
  store.set("hg-cookie-notice-ok", "1");
  tabs.forEach((fn) => fn({ key: "hg-cookie-notice-ok" }));
  assert.deepEqual(calls, ["off", "on"]);
  stop();
});

test("the browser's own no wins", () => {
  for (const nav of [{ doNotTrack: "1" }, { doNotTrack: "yes" }, { globalPrivacyControl: true }]) assert.equal(browserSaysNo(nav), true);
  for (const nav of [{}, { doNotTrack: null }, { doNotTrack: "0" }, { doNotTrack: "unspecified" }, { globalPrivacyControl: false }]) assert.equal(browserSaysNo(nav), false);
});

test("clean-up takes only what usage tracking left", () => {
  for (const k of ["ph_phc_x_posthog", "ph_phc_x_window_id", "hg-visit-days", "hg-counted:listing-1"]) assert.equal(isLeftover(k), true, k);
  for (const k of ["hg-cookie-notice-ok", "__ph_opt_in_out_phc_x", "sb-auth-token", "hg_lang", "my-ph_note"]) assert.equal(isLeftover(k), false, k);
  assert.deepEqual(cookieDomains("www.horsegpt.com"), ["www.horsegpt.com", "horsegpt.com"]);
  assert.deepEqual(cookieDomains("localhost"), []);
});
