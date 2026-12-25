// The app scrolls inside its own frame, so a "full page" picture would stop at the bottom of the window. This makes the
// window as tall as what is inside, so the picture and the list of blank parts cover the whole screen.
import type { Page } from "@playwright/test";

const TALLEST_PIXELS = 16_000; // the browser can't draw a taller picture in one piece
const ROUNDS = 4; // a taller window can load more rows, which need a taller window again
const SETTLE_MS = 4000;
const EDGE_PIXELS = 2; // a tab bar is a pixel taller than its frame; nothing to read is hidden there

/** Pixels the largest scrolling part of the page still hides below its edge. */
const hidden = (page: Page) => page.evaluate(() => {
  const scrolls = (e: Element) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientWidth > window.innerWidth / 2;
  const parts = [document.documentElement, ...[...document.querySelectorAll("body *")].filter(scrolls)];
  return Math.max(...parts.map((e) => e.scrollHeight - e.clientHeight));
});

/** Grows the window until nothing is hidden. Says so when the screen is longer than one picture can hold. */
export async function showWholePage(page: Page): Promise<string | null> {
  const { width, height } = page.viewportSize()!;
  const tallest = Math.floor(TALLEST_PIXELS / await page.evaluate(() => window.devicePixelRatio));
  let tall = height;
  for (let round = 0; round < ROUNDS && tall < tallest; round += 1) {
    const more = await hidden(page);
    if (more <= EDGE_PIXELS) return null;
    tall = Math.min(tall + more, tallest);
    await page.setViewportSize({ width, height: tall });
    await page.waitForLoadState("networkidle", { timeout: SETTLE_MS }).catch(() => undefined);
  }
  return (await hidden(page)) > EDGE_PIXELS ? "the screen goes on below this picture" : null;
}
