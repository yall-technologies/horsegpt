// Strips a person can close are in the page from the start, and closed ones are hidden before the first paint (SAAS-014).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DISMISSED_SCRIPT, DISMISS_KEYS } from "../../src/core/ui/dismissed-script.ts";

const run = (saved) => {
  const documentElement = { dataset: {} };
  const localStorage = { getItem: (key) => { if (!saved) throw new Error("blocked"); return saved[key] ?? null; } };
  new Function("document", "localStorage", DISMISSED_SCRIPT)({ documentElement }, localStorage);
  return documentElement.dataset.off;
};

test("lists only what this browser closed, whatever the answer was", () => {
  assert.equal(run({}), "");
  assert.equal(run({ "hg-phone-banner-off": "1" }), "phone-banner");
  assert.equal(run({ "hg-phone-banner-off": "1", "hg-cookie-notice-ok": "0" }), "phone-banner cookie-notice");
});

test("a browser that blocks storage still loads the page", () => assert.equal(run(null), undefined));

test("every strip has its hiding rule in the stylesheet", () => {
  const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8");
  for (const name of Object.keys(DISMISS_KEYS)) assert.ok(css.includes(`html[data-off~="${name}"] [data-dismiss="${name}"]`), name);
});
