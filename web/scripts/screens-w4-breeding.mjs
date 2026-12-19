// Dev-only: phone and laptop screenshots + axe for the breeding screens (board, track a breeding, timeline,
// stallion, planner, color calculator). Sample data: scripts/mock-wave4/breeding.mjs (care samples for the mares).
//   OUT=/path PREFIX=w4-breeding BASE_URL=http://localhost:3600 MOCK_SUPABASE=http://localhost:4011 node scripts/screens-w4-breeding.mjs [name-filter]
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "w4-breeding";
const ONLY = process.argv[2];
mkdirSync(OUT, { recursive: true });

const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const ID = { lacey: "b0000000-0000-4000-8000-000000000001", rio: "b0000000-0000-4000-8000-000000000002", pepper: "b0000000-0000-4000-8000-000000000003", foaled: "b0000000-0000-4000-8000-000000000004" };
const STALLION = "11111111-1111-4111-8111-0000000000b1";

const scrollTo = (locator) => locator.first().evaluate((el) => {
  let box = el.parentElement;
  while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  if (box) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 8;
  else el.scrollIntoView();
});

const SCREENS = [
  { name: "board", path: "/breeding" },
  { name: "board-quick-check", path: "/breeding", run: async (page) => {
      await page.getByRole("button", { name: "Log a check" }).first().click();
      await page.getByRole("button", { name: "In foal" }).first().waitFor();
    } },
  { name: "board-check-saved", path: "/breeding", run: async (page) => {
      await page.getByRole("button", { name: "Log a check" }).first().click();
      await page.getByRole("button", { name: "In foal" }).first().click();
      await page.getByRole("link", { name: "Open her timeline" }).waitFor();
    } },
  { name: "board-lower", path: "/breeding", run: (page) => scrollTo(page.locator("#stal-h")) },
  { name: "board-empty", path: "/breeding", mode: "empty" },
  { name: "board-error", path: "/breeding", mode: "fail" },
  { name: "board-not-on", path: "/breeding", mode: "missing" },
  { name: "new", path: "/breeding/new" },
  { name: "new-search", path: "/breeding/new", run: async (page) => {
      await page.getByLabel("Find a stallion").fill("shawne");
      await page.getByRole("button", { name: "Find", exact: true }).click();
      await page.getByRole("button", { name: /SAMPLE HIGH GROVE/ }).first().waitFor();
      await scrollTo(page.getByLabel("Find a stallion"));
    } },
  { name: "new-filled", path: "/breeding/new?mare=11111111-1111-4111-8111-000000000003", run: async (page) => {
      await page.getByLabel("Find a stallion").fill("dusty echo");
      await page.getByRole("button", { name: "Find", exact: true }).click();
      await page.getByRole("button", { name: /SAMPLE DUSTY ECHO/ }).click();
      await page.getByText("Fresh cooled").click();
      await page.getByLabel("Bred on").fill(new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10));
      await scrollTo(page.getByText("3. How and when"));
    } },
  { name: "new-request", path: "/breeding/new?stallion=22222222-2222-4222-8222-000000000001&stallion_name=SAMPLE%20HIGH%20GROVE" },
  { name: "timeline-in-foal", path: `/breeding/${ID.lacey}` },
  { name: "timeline-plan", path: `/breeding/${ID.lacey}`, run: (page) => scrollTo(page.locator("#plan-h")) },
  { name: "timeline-history", path: `/breeding/${ID.lacey}`, run: (page) => scrollTo(page.locator("#tl-h")) },
  { name: "timeline-fee", path: `/breeding/${ID.lacey}`, run: async (page) => {
      await page.getByText(/^Contract and stud fee/).click();
      await scrollTo(page.getByText(/^Contract and stud fee/));
    } },
  { name: "timeline-semen", path: `/breeding/${ID.lacey}`, run: async (page) => {
      await page.getByText(/^Semen order and arrival/).click();
      await scrollTo(page.getByText(/^Semen order and arrival/));
    } },
  { name: "timeline-check-due", path: `/breeding/${ID.rio}` },
  { name: "timeline-booked", path: `/breeding/${ID.pepper}` },
  { name: "timeline-foaled", path: `/breeding/${ID.foaled}` },
  { name: "timeline-growth", path: `/breeding/${ID.foaled}`, run: (page) => scrollTo(page.locator("#foal-h")) },
  { name: "timeline-missing", path: "/breeding/b0000000-0000-4000-8000-0000000000ff" },
  { name: "stallion", path: `/breeding/stallion/${STALLION}` },
  { name: "stallion-records", path: `/breeding/stallion/${STALLION}`, run: (page) => scrollTo(page.locator("#coll-h")) },
  { name: "plan", path: "/breeding/plan" },
  { name: "plan-cross", path: "/breeding/plan?m=r:w4b-mare&mn=SAMPLE%20FAME%20AND%20DASH&s=r:w4b-stallion&sn=SAMPLE%20FAMOUS%20STREAK" },
  { name: "plan-ancestors", path: "/breeding/plan?m=r:w4b-mare&mn=SAMPLE%20FAME%20AND%20DASH&s=r:w4b-stallion&sn=SAMPLE%20FAMOUS%20STREAK", run: (page) => scrollTo(page.locator("#ped-h")) },
  { name: "plan-outcross", path: "/breeding/plan?m=r:5447175&mn=SAMPLE%20BRISK%20ARROW&s=r:39616&sn=SAMPLE%20DUSTY%20ECHO" },
  { name: "color", path: "/breeding/color" },
  { name: "color-palomino", path: "/breeding/color?sire=palomino&dam=palomino" },
  { name: "color-overo", path: "/breeding/color?sire=bay&dam=chestnut&sp=O&dp=O" },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (ONLY && !s.name.includes(ONLY)) continue;
    await fetch(`${MOCK}/__w4breeding?mode=${s.mode ?? "normal"}&reset=1`);
    const ctx = await browser.newContext({ ...opts, baseURL: APP });
    await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }, { name: "tz", value: "America/Chicago", url: APP }]);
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
await fetch(`${MOCK}/__w4breeding?mode=normal&reset=1`);
await browser.close();
process.exit(bad ? 1 : 0);
