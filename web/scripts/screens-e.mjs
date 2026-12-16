// Dev-only: phone and laptop screenshots of group E screens (race picks, cattle and stock, for sale, business
// enquiries) with an axe check on each. Same setup as scripts/screens-care.mjs:
//   MOCK_SUPABASE_PORT=55451 node scripts/mock-supabase.mjs &   (sample data in scripts/mock-e.mjs)
//   build and start the app against it, then:
//   BASE_URL=http://localhost:55452 MOCK_SUPABASE=http://localhost:55451 OUT=/path PREFIX=me ONLY=racing node scripts/screens-e.mjs
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "me";
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
mkdirSync(OUT, { recursive: true });

const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const mode = (m) => fetch(`${MOCK}/__e?mode=${m}`);
const admin = (on) => fetch(`${MOCK}/__e_admin?on=${on ? 1 : 0}`);
const CARD = "e0000000-0000-4000-8000-000000000001", PAST = "e0000000-0000-4000-8000-000000000002", STEER = "e0000000-0000-4000-8000-000000000011";
const CSV = "1, Sample Dancer, Sample Jockey, Sample Trainer, 5-2\n2, Sample Comet, Sample Rider, Sample Barn, 3/1\n3, Sample Dust, , , abc\n";

const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const SCREENS = [
  { name: "racing", path: "/racing" },
  { name: "racing-leaders", path: "/racing?tab=leaders" },
  { name: "racing-card", path: `/racing/${CARD}` },
  { name: "racing-card-full", path: `/racing/${CARD}`, full: true, run: async (p) => { await p.locator("details summary").first().click(); } },
  { name: "racing-results-in", path: `/racing/${PAST}`, full: true },
  { name: "racing-new", path: "/racing/new" },
  { name: "racing-new-read", path: "/racing/new", full: true, run: async (p) => { await p.getByLabel("Horses in the race").fill(CSV); } },
  { name: "racing-empty", path: "/racing", mode: "empty" },
  { name: "racing-error", path: "/racing", mode: "fail" },
  { name: "stock", path: "/stock" },
  { name: "stock-animal", path: `/stock/${STEER}`, full: true },
  { name: "stock-health", path: `/stock/${STEER}?tab=health` },
  { name: "stock-details", path: `/stock/${STEER}?tab=details`, full: true },
  { name: "stock-new", path: "/stock/new", full: true },
  { name: "stock-empty", path: "/stock", mode: "empty" },
  { name: "stock-error", path: "/stock", mode: "fail" },
  { name: "featured", path: "/featured", full: true },
  { name: "featured-empty", path: "/featured", mode: "empty" },
  { name: "featured-error", path: "/featured", mode: "fail" },
  { name: "business", path: "/business", full: true },
  { name: "business-sent", path: "/business", run: async (p) => {
      await p.getByLabel("Name of your group or business").fill("Sample Breed Registry");
      await p.getByLabel("You are a").selectOption("breed_registry");
      await p.getByLabel("Registry or pedigree lookup").check();
      await p.getByLabel("Tell us what you need").fill("Members want to look up horses and pedigrees from their phones.");
      await p.getByRole("button", { name: "Send enquiry" }).click();
      await p.getByText("Thanks. We got it").waitFor();
    } },
  { name: "admin-business", path: "/admin/business", admin: true },
];

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (s.only && s.only !== size) continue;
    if (ONLY && !ONLY.test(s.name)) continue;
    await mode(s.mode ?? "normal");
    await admin(Boolean(s.admin));
    const ctx = await browser.newContext({ ...opts, baseURL: APP, timezoneId: "America/Chicago" });
    await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }, { name: "tz", value: "America/Chicago", url: APP }]);
    const page = await ctx.newPage();
    await page.goto(s.path, { waitUntil: "networkidle" });
    if (s.run) await s.run(page);
    await page.waitForTimeout(300);
    if (s.full) await page.addStyleTag({ content: "body, body > div, .h-dvh { height: auto !important; overflow: visible !important; } main { overflow: visible !important; }" });
    const file = `${OUT}/${PREFIX}-${s.name}-${size}.jpg`;
    await page.screenshot({ path: file, type: "jpeg", quality: 82, fullPage: Boolean(s.full) });
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const v = r.violations.map((x) => `${x.impact} ${x.id} (${x.nodes.length}): ${x.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
    const serious = r.violations.filter((x) => x.impact === "serious" || x.impact === "critical").length;
    bad += serious;
    console.log(`${serious ? "AXE " : "ok  "} ${file}${v.length ? "\n      " + v.join("\n      ") : ""}`);
    await ctx.close();
  }
}
await mode("normal");
await admin(false);
await browser.close();
console.log(bad ? `${bad} serious/critical axe problems` : "axe: no serious or critical problems");
process.exit(bad ? 1 : 0);
