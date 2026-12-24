import assert from "node:assert/strict";
import { test } from "node:test";
import { devices } from "@playwright/test";
import { devicesFor } from "../e2e/browsers.ts";

test("each browser's run uses devices of that browser", () => {
  for (const browser of ["chromium", "webkit", "firefox"]) {
    for (const name of Object.values(devicesFor(browser))) assert.equal(devices[name]?.defaultBrowserType, browser, name);
  }
});

test("no name means Chrome, and an unknown name stops the run", () => {
  assert.equal(devicesFor().phone, "Pixel 7");
  assert.throws(() => devicesFor("safari"), /PW_BROWSER/);
});
