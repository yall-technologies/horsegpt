// Dev-only: phone and laptop screenshots + axe for the marketplace (browse, listing, contact a seller, post an ad,
// my ads and leads, saved, seller reviews). Uses the test stand-ins (mock-supabase.mjs with scripts/mock-wave4/market.mjs):
//   OUT=/path PREFIX=w4-market BASE_URL=http://localhost:3600 MOCK_SUPABASE=http://localhost:4011 node scripts/screens-w4-market.mjs [name-filter]
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "w4-market";
const ONLY = process.argv[2];
mkdirSync(OUT, { recursive: true });

const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const LUCY = "/market/1157e000-0000-4000-8000-000000000001";
const MINE = "/market/1157e000-0000-4000-8000-000000000016";
const scrollTo = (locator) => locator.evaluate((el) => {
  let box = el.parentElement;
  while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  if (box) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 8;
  else el.scrollIntoView();
});
const phone = (page) => (page.viewportSize()?.width ?? 1440) < 700;

const SCREENS = [
  { name: "browse", path: "/market" },
  { name: "browse-filtered", path: "/market?kind=horse_sale&sex=mare&state=TX&sort=price_low" },
  { name: "browse-filters-open", path: "/market?kind=horse_sale", run: async (page) => { if (phone(page)) await page.getByText("Filters and sort").click(); } },
  { name: "browse-tack", path: "/market?kind=tack" },
  { name: "browse-trailers", path: "/market?kind=trailer" },
  { name: "browse-saved-search", path: "/market?kind=trailer", run: async (page) => {
      await page.getByRole("button", { name: "Tell me about new matches" }).first().click();
      await page.getByText(/^Saved\. New ads that match/).first().waitFor();
    } },
  { name: "browse-no-match", path: "/market?kind=property&max=1000" },
  { name: "browse-missing", path: "/market", mode: "missing" },
  { name: "browse-error", path: "/market", mode: "fail" },
  { name: "listing", path: LUCY },
  { name: "listing-records", path: LUCY, run: (page) => scrollTo(page.locator("#rec-h")) },
  { name: "listing-trial", path: LUCY, run: async (page) => {
      await page.getByRole("button", { name: "Request a trial ride" }).click();
      await page.getByLabel("Message to the seller").waitFor();
      await scrollTo(page.getByLabel("Message to the seller"));
    } },
  { name: "listing-offer-sent", path: LUCY, run: async (page) => {
      await page.getByRole("button", { name: "Make an offer" }).click();
      await page.getByLabel("Your offer in dollars").fill("41000");
      await page.getByRole("button", { name: "Send", exact: true }).click();
      await page.getByText("Offer sent.").waitFor();
      await scrollTo(page.getByText("Offer sent."));
    } },
  { name: "listing-saved-heart", path: LUCY, run: async (page) => { await page.getByRole("button", { name: "Save", exact: true }).click(); await page.waitForTimeout(500); } },
  { name: "listing-trailer", path: "/market/1157e000-0000-4000-8000-000000000013" },
  { name: "listing-rehome", path: "/market/1157e000-0000-4000-8000-000000000008" },
  { name: "listing-mine", path: MINE },
  { name: "listing-gone", path: "/market/00000000-0000-4000-8000-00000000dead" },
  { name: "new-pick", path: "/market/new" },
  { name: "new-from-horse", path: "/market/new?kind=horse_sale&horse=11111111-1111-4111-8111-000000000002" },
  { name: "new-write", path: "/market/new?kind=horse_sale&horse=11111111-1111-4111-8111-000000000002", run: async (page) => {
      await page.getByRole("button", { name: "Write my ad" }).click();
      await page.getByText(/first draft from your facts|Written by HorseGPT/).waitFor({ timeout: 40_000 });
      await scrollTo(page.locator("#desc-h"));
    } },
  { name: "new-errors", path: "/market/new?kind=horse_sale", run: async (page) => {
      await page.getByRole("button", { name: "Publish ad" }).click();
      await page.getByText("A few things need fixing").waitFor();
    } },
  { name: "new-tack-preview", path: "/market/new?kind=tack", run: async (page) => {
      await page.getByLabel("Title").fill("Circle Y barrel saddle, 13.5 in");
      await page.getByLabel("Category").selectOption("Saddle");
      await page.getByLabel("Condition").selectOption("Good");
      await page.getByLabel("Price in dollars").fill("1450");
      await page.getByLabel("State").selectOption("TX");
      await page.getByRole("button", { name: /^Preview/ }).click();
      await scrollTo(page.locator("#preview-h"));
    } },
  { name: "new-tack-posted", path: "/market/new?kind=tack", run: async (page) => {
      await page.getByLabel("Title").fill("Circle Y barrel saddle, 13.5 in");
      await page.getByLabel("Category").selectOption("Saddle");
      await page.getByLabel("Price in dollars").fill("1450");
      await page.getByLabel("State").selectOption("TX");
      await page.getByRole("button", { name: "Publish ad" }).click();
      await page.getByText("Your ad is live.").waitFor();
    } },
  { name: "edit", path: `${MINE}/edit` },
  { name: "mine", path: "/market/mine" },
  { name: "mine-feature", path: "/market/mine", run: async (page) => { await page.getByRole("button", { name: /^Feature this ad/ }).first().click(); } },
  { name: "mine-leads", path: "/market/mine?tab=leads" },
  { name: "mine-empty", path: "/market/mine", mode: "empty" },
  { name: "saved", path: "/market/saved" },
  { name: "saved-empty", path: "/market/saved", mode: "empty" },
  { name: "seller", path: `/market/sellers/5e11e400-0000-4000-8000-000000000001?l=1157e000-0000-4000-8000-000000000001` },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (ONLY && !s.name.includes(ONLY)) continue;
    await fetch(`${MOCK}/__w4market?reset=1&mode=${s.mode ?? "normal"}`);
    const ctx = await browser.newContext({ ...opts, baseURL: APP });
    await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }]);
    const page = await ctx.newPage();
    try {
      await page.goto(s.path, { waitUntil: "networkidle" });
      if (s.run) await s.run(page);
      await page.waitForTimeout(500);
      const file = `${OUT}/${PREFIX}-${s.name}-${size}.jpg`;
      await page.screenshot({ path: file, type: "jpeg", quality: 82 });
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      const v = r.violations.map((x) => `${x.impact} ${x.id} (${x.nodes.length}): ${x.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
      const serious = r.violations.filter((x) => x.impact === "serious" || x.impact === "critical").length;
      bad += serious;
      console.log(`${serious ? "AXE " : "ok  "} ${file}${v.length ? "\n      " + v.join("\n      ") : ""}`);
    } catch (e) {
      bad += 1;
      console.log(`FAIL ${s.name}-${size}: ${e.message.split("\n")[0]}`);
      await page.screenshot({ path: `${OUT}/${PREFIX}-${s.name}-${size}-FAILED.jpg`, type: "jpeg", quality: 60 }).catch(() => {});
    }
    await ctx.close();
  }
}
await fetch(`${MOCK}/__w4market?reset=1&mode=normal`);
await browser.close();
process.exit(bad ? 1 : 0);
