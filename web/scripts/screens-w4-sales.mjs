// Dev-only: phone and laptop screenshots + axe for the Wave 4 sales and auctions screens (sale results, catalogs
// with private notes, price and prospect scoring, name check, online auctions, bidding, hosting a sale).
// Needs the dev server and the two stand-ins (mock-supabase.mjs on :4011, mock-services.mjs on :4010), whose
// sample data for these screens is in scripts/mock-wave4/sales.mjs. Then:
//   OUT=/path PREFIX=w4-sales BASE_URL=http://localhost:3600 MOCK_SUPABASE=http://localhost:4011 node scripts/screens-w4-sales.mjs [name-filter]
// VIDEO=1 also records (run with the filter "video" to record only) two short phone clips (research a sale horse; bid in an online auction) as .webm in OUT.
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "w4-sales";
const ONLY = process.argv[2];
mkdirSync(OUT, { recursive: true });

const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const A1 = "/auctions/a1000000-0000-4000-8000-000000000001";
const HP = "/sales/catalogs/Heritage%20Place%20Fall%20Sale%202026";

// Scrolls the app's scrolling panel (not the window) so the element is at the top of the screenshot.
const scrollTo = (locator) => locator.first().evaluate((el) => {
  let box = el.parentElement;
  while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  if (box) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 8;
  else el.scrollIntoView();
});
// The first of my active listings (from the market stand-in when it runs, else the sales stand-in's own).
const pickListing = (page) => page.getByRole("group", { name: "Listings to sell" }).getByRole("checkbox").first().check();
const openBid = async (page, lot) => {
  await page.getByRole("button", { name: new RegExp(`^Bid .* on lot ${lot}$`) }).click();
  await page.getByRole("dialog").waitFor();
};

const SCREENS = [
  { name: "results", path: "/sales" },
  { name: "results-sire-history", path: "/sales?sire=SAMPLE+DUSTY+DRIFTER" },
  { name: "results-sire-table", path: "/sales?sire=SAMPLE+DUSTY+DRIFTER", run: (p) => scrollTo(p.locator("#res-h")) },
  { name: "results-arqana-eur", path: "/sales?platform=arqana" },
  { name: "results-horse", path: "/sales?q=SAMPLE+DUSTY+ECHO" },
  { name: "results-by-price", path: "/sales?year=2026&sort=price" },
  { name: "results-none", path: "/sales?q=NOT+A+SALE+HORSE" },
  { name: "results-empty", path: "/sales", mode: "empty" },
  { name: "results-error", path: "/sales", mode: "fail" },
  { name: "results-missing", path: "/sales", mode: "missing" },
  { name: "catalogs", path: "/sales/catalogs" },
  { name: "catalogs-error", path: "/sales/catalogs", mode: "fail" },
  { name: "catalog", path: HP },
  { name: "catalog-rate", path: HP, run: async (p) => {
      const lot = p.locator("#hip-118");
      await scrollTo(lot);
      await lot.getByRole("button", { name: "Rate or add a note for hip 118" }).click();
      await lot.locator("label", { hasText: /^4 of 5$/ }).click();
      await lot.getByLabel("My note (only you see it)").fill("Pretty mover, short back. Ask about the hocks.");
    } },
  { name: "catalog-saved", path: HP, run: async (p) => {
      const lot = p.locator("#hip-118");
      await scrollTo(lot);
      await lot.getByRole("button", { name: "Rate or add a note for hip 118" }).click();
      await lot.locator("label", { hasText: /^4 of 5$/ }).click();
      await lot.getByLabel("My note (only you see it)").fill("Pretty mover, short back. Ask about the hocks.");
      await lot.getByRole("button", { name: "Save note" }).click();
      await lot.getByText("Note saved. Only you can see it.").waitFor();
    } },
  { name: "catalog-mine", path: `${HP}?mine=1` },
  { name: "catalog-mine-empty", path: "/sales/catalogs/Pink%20Buckle%20Elite%20Sale%202026?mine=1" },
  { name: "catalog-arqana", path: "/sales/catalogs/Arqana%20August%20Yearling%20Sale%202026" },
  { name: "price-pick", path: "/sales/price" },
  { name: "price-registry", path: "/sales/price?find=brisk%20arrow" },
  { name: "price-report", path: "/sales/price?horse=SAMPLE+SILVER+CREEK&sire=SAMPLE+DUSTY+DRIFTER&dam=SAMPLE+SILVER+GROVE&sex=F&foal=2025" },
  { name: "price-report-score", path: "/sales/price?horse=SAMPLE+SILVER+CREEK&sire=SAMPLE+DUSTY+DRIFTER&dam=SAMPLE+SILVER+GROVE&sex=F&foal=2025", run: (p) => scrollTo(p.locator("#score-h")) },
  { name: "price-report-comps", path: "/sales/price?horse=SAMPLE+SILVER+CREEK&sire=SAMPLE+DUSTY+DRIFTER&dam=SAMPLE+SILVER+GROVE&sex=F&foal=2025", run: (p) => scrollTo(p.locator("#comp-h")) },
  { name: "price-registry-horse", path: "/sales/price?reg=5447175&horse=SAMPLE+BRISK+ARROW&foal=2010&sex=M" },
  { name: "price-thin", path: "/sales/price?sire=SAMPLE+GOLDEN+CREEK&gs=SAMPLE+LONE+CREEK&sex=C&foal=2025" },
  { name: "price-error", path: "/sales/price?sire=SAMPLE+DUSTY+DRIFTER", mode: "fail" },
  { name: "name-check", path: "/sales/name-check" },
  { name: "name-taken-ideas", path: "/sales/name-check?name=sample+keen+creek&sire=SAMPLE+DUSTY+DRIFTER&dam=SAMPLE+SILVER+GROVE" },
  { name: "name-ideas", path: "/sales/name-check?name=sample+keen+creek&sire=SAMPLE+DUSTY+DRIFTER&dam=SAMPLE+SILVER+GROVE", run: (p) => scrollTo(p.locator("#ideas-h")) },
  { name: "name-free-rules", path: "/sales/name-check?name=Sir+Reginald+Thunderbolt%27s" },
  { name: "name-missing", path: "/sales/name-check?name=FAME+JET", mode: "missing" },
  { name: "auctions", path: "/auctions" },
  { name: "auctions-upcoming", path: "/auctions?tab=upcoming" },
  { name: "auctions-closed", path: "/auctions?tab=closed" },
  { name: "auctions-empty", path: "/auctions", mode: "empty" },
  { name: "auctions-error", path: "/auctions", mode: "fail" },
  { name: "auctions-missing", path: "/auctions", mode: "missing" },
  { name: "auction-live", path: A1 },
  { name: "auction-lots", path: A1, run: (p) => scrollTo(p.getByRole("list", { name: "Lots" })) },
  { name: "auction-bid-sheet", path: A1, run: (p) => openBid(p, 4) },
  { name: "auction-bid-max", path: A1, run: async (p) => {
      await openBid(p, 4);
      await p.getByLabel("Top bid (optional)").fill("5000");
    } },
  { name: "auction-bid-winning", path: A1, run: async (p) => {
      await openBid(p, 4);
      await p.getByRole("button", { name: /^Place .* bid$/ }).click();
      await p.getByText(/You're winning at/).waitFor();
    } },
  { name: "auction-bid-outbid", path: A1, run: async (p) => {
      await openBid(p, 2);
      await p.getByRole("button", { name: /^Place .* bid$/ }).click();
      await p.getByText(/You've been outbid/).waitFor();
    } },
  { name: "auction-bid-too-low", path: A1, run: async (p) => {
      await openBid(p, 4);
      await p.getByLabel("Your bid in dollars").fill("100");
      await p.getByRole("button", { name: /^Place .* bid$/ }).click();
      await p.getByRole("alert").waitFor();
    } },
  { name: "auction-after-bid", path: A1, run: async (p) => {
      await openBid(p, 4);
      await p.getByRole("button", { name: /^Place .* bid$/ }).click();
      await p.getByText(/You're winning at/).waitFor();
      await p.getByRole("button", { name: "Done" }).click();
      await scrollTo(p.getByRole("list", { name: "Lots" }).locator("li").nth(2));
    } },
  { name: "auction-upcoming", path: "/auctions/a1000000-0000-4000-8000-000000000002" },
  { name: "auction-closed", path: "/auctions/a1000000-0000-4000-8000-000000000003" },
  { name: "auction-error", path: A1, mode: "fail" },
  { name: "auction-none", path: "/auctions/a1000000-0000-4000-8000-0000000000ff" },
  { name: "host", path: "/auctions/new" },
  { name: "host-lots", path: "/auctions/new", run: async (p) => {
      await p.getByLabel("Sale name").fill("Cedar Draw Spring Prospect Sale");
      await pickListing(p);
      await p.getByLabel("Reserve ($, optional)").first().fill("12000");
      await scrollTo(p.locator("#h-lots"));
    } },
  { name: "host-published", path: "/auctions/new", run: async (p) => {
      await p.getByLabel("Sale name").fill("Cedar Draw Spring Prospect Sale");
      await pickListing(p);
      await p.getByLabel("Reserve ($, optional)").first().fill("12000");
      await p.getByRole("checkbox", { name: /I'll honor winning bids/ }).check();
      await p.getByRole("button", { name: /^Publish sale/ }).click();
      await p.getByText("Your sale is published.").waitFor();
    } },
  { name: "host-missing-terms", path: "/auctions/new", run: async (p) => {
      await p.getByLabel("Sale name").fill("Cedar Draw Spring Prospect Sale");
      await pickListing(p);
      await p.getByRole("button", { name: /^Publish sale/ }).click();
      await p.getByRole("alert").waitFor();
    } },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (ONLY && !s.name.includes(ONLY)) continue;
    await fetch(`${MOCK}/__w4sales?mode=${s.mode ?? "normal"}`);
    const ctx = await browser.newContext({ ...opts, baseURL: APP, timezoneId: "America/Chicago" });
    await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }, { name: "tz", value: "America%2FChicago", url: APP }]);
    const page = await ctx.newPage();
    try {
      await page.goto(s.path, { waitUntil: "networkidle" });
      if (s.run) await s.run(page);
      await page.waitForTimeout(400);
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

// Two short phone recordings of the flows, for the checklist.
if (process.env.VIDEO === "1" && (!ONLY || ONLY === "video")) {
  // Frames are screenshots taken while the steps run (4 a second), joined into a .webm with the system ffmpeg.
  const clip = async (name, steps) => {
    await fetch(`${MOCK}/__w4sales?mode=normal`);
    const dir = join(tmpdir(), `w4-sales-${name}`);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const ctx = await browser.newContext({ ...SIZES.phone, deviceScaleFactor: 1, baseURL: APP, timezoneId: "America/Chicago" });
    await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }, { name: "tz", value: "America%2FChicago", url: APP }]);
    const page = await ctx.newPage();
    let n = 0;
    let running = true;
    const shooter = (async () => {
      while (running) {
        const t = Date.now();
        await page.screenshot({ path: join(dir, `f${String(n++).padStart(4, "0")}.jpg`), type: "jpeg", quality: 80 }).catch(() => { n -= 1; });
        await new Promise((r) => setTimeout(r, Math.max(0, 250 - (Date.now() - t))));
      }
    })();
    try { await steps(page); } catch (e) { bad += 1; console.log(`FAIL video ${name}: ${e.message.split("\n")[0]}`); }
    running = false;
    await shooter;
    await ctx.close();
    const out = `${OUT}/${PREFIX}-${name}-phone.webm`;
    const r = spawnSync(process.env.FFMPEG ?? "ffmpeg", ["-y", "-loglevel", "error", "-framerate", "4", "-i", join(dir, "f%04d.jpg"), "-c:v", "libvpx", "-b:v", "900k", "-pix_fmt", "yuv420p", out]);
    if (r.status === 0) console.log(`ok   ${out} (${n} frames)`);
    else { bad += 1; console.log(`FAIL video ${name}: ffmpeg ${String(r.stderr ?? r.error).slice(0, 200)}`); }
  };
  const pause = (p, ms = 900) => p.waitForTimeout(ms);
  await clip("flow-research", async (p) => {
    await p.goto("/sales", { waitUntil: "networkidle" }); await pause(p);
    await p.getByLabel("Sire").fill("SAMPLE DUSTY DRIFTER"); await pause(p, 500);
    await p.getByRole("button", { name: "Search sales" }).click(); await p.getByText(/Price history/).waitFor(); await pause(p, 1500);
    await scrollTo(p.locator("#res-h")); await pause(p, 1500);
    await p.getByRole("link", { name: "SAMPLE SILVER CREEK" }).first().click(); await p.locator("#range-h").waitFor(); await pause(p, 1500);
    await scrollTo(p.locator("#score-h")); await pause(p, 2000);
    await p.getByRole("link", { name: "Names", exact: true }).click(); await p.getByLabel("Name to check").waitFor();
    await p.getByLabel("Name to check").fill("SAMPLE KEEN CREEK"); await p.getByLabel("Sire (for ideas)").fill("SAMPLE DUSTY DRIFTER"); await p.getByLabel("Dam (for ideas)").fill("SAMPLE SILVER GROVE");
    await p.getByRole("button", { name: "Check name" }).click(); await p.getByText(/Taken in the registry copy/).waitFor(); await pause(p, 1500);
    await scrollTo(p.locator("#ideas-h")); await pause(p, 1800);
  });
  await clip("flow-bid", async (p) => {
    await p.goto("/auctions", { waitUntil: "networkidle" }); await pause(p);
    await p.getByRole("link", { name: /Cedar Draw Winter Prospect Sale/ }).click(); await p.getByRole("list", { name: "Lots" }).waitFor(); await pause(p, 1500);
    await scrollTo(p.getByRole("list", { name: "Lots" }).locator("li").nth(3)); await pause(p, 1200);
    await openBid(p, 4); await pause(p, 1200);
    await p.getByLabel("Top bid (optional)").fill("5000"); await pause(p, 800);
    await p.getByRole("button", { name: /^Place .* bid$/ }).click(); await p.getByText(/You're winning at/).waitFor(); await pause(p, 1800);
    await p.getByRole("button", { name: "Done" }).click(); await pause(p, 2500);
  });
}
await fetch(`${MOCK}/__w4sales?mode=normal`);
await browser.close();
process.exit(bad ? 1 : 0);
