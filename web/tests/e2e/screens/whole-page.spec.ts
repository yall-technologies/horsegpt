// The picture of a long screen has to reach its last line, also when the app scrolls inside its own frame.
import { expect, test } from "@playwright/test";
import { blankParts } from "../../fixtures/screens/blank-words";
import { showWholePage } from "../../fixtures/screens/whole-page";

const LONG = 3000;
const ENDLESS = 60_000;
const PNG_HEIGHT_AT = 20;
const framed = (tall: number) => `<body style="margin:0"><div style="height:100dvh;display:flex;flex-direction:column">
  <header>Top</header><main style="flex:1;min-height:0;overflow-y:auto"><div style="height:${tall}px"></div>
  <p id="last">No pedigree on file</p></main></div></body>`;

test("a long screen gives a tall picture that holds its last line", async ({ page }) => {
  await page.setContent(framed(LONG));
  await expect(page.locator("#last")).not.toBeInViewport();
  expect(await showWholePage(page)).toBeNull();
  await expect(page.locator("#last")).toBeInViewport({ ratio: 1 });
  const scale = await page.evaluate(() => window.devicePixelRatio);
  expect((await page.screenshot({ fullPage: true })).readUInt32BE(PNG_HEIGHT_AT) / scale).toBeGreaterThan(LONG);
});

test("a tab bar one pixel taller than its frame hides nothing", async ({ page }) => {
  await page.setContent(`<body style="margin:0"><nav style="overflow-x:auto;height:47px"><div style="height:48px">Tabs</div></nav></body>`);
  const before = page.viewportSize();
  expect(await showWholePage(page)).toBeNull();
  expect(page.viewportSize()).toEqual(before);
});

test("a screen too long for one picture says so", async ({ page }) => {
  await page.setContent(framed(ENDLESS));
  expect(await showWholePage(page)).toContain("goes on below");
});

test("a question to a visitor is not an empty list", async ({ page }) => {
  await page.setContent("<p>No account yet? HorseGPT is invite-only.</p><p>No invite yet? Ask a member.</p><p>No horses here</p>");
  expect(await blankParts(page)).toEqual(["No horses here"]);
});
