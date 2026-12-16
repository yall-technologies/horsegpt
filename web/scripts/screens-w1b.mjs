// Dev-only: phone and laptop screenshots + axe for the private-test screens (phone sign-in, Send feedback, tester gate).
// Setup: scripts/mock-supabase.mjs + scripts/mock-w1b.mjs in front of it, app built against mock-w1b and started with
// PHONE_SIGNIN=1 FEEDBACK_BUTTON=1; optionally a second app with TESTER_MODE=1 for the invite-only page (GATE_URL).
//   BASE_URL=http://localhost:3813 GATE_URL=http://localhost:3814 MOCK_W1B=http://localhost:4713 OUT=/path node scripts/screens-w1b.mjs [filter]
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const GATE = process.env.GATE_URL;
const MOCK = process.env.MOCK_W1B ?? "http://localhost:4013";
const OUT = (process.env.OUT ?? "screens").replace(/\/?$/, "/");
const ONLY = process.argv[2] ? new RegExp(process.argv[2]) : null;
mkdirSync(OUT, { recursive: true });
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
};
const sendCode = async (p, number = "512 555 0123") => {
  await p.getByLabel("Cell number").fill(number);
  await p.getByRole("button", { name: "Text me a code" }).click();
};
const openSheet = async (p, size) => {
  if (size === "phone") await p.getByRole("button", { name: "Send feedback" }).click();
  else { await p.getByRole("button", { name: "Account menu" }).click(); await p.getByRole("menuitem", { name: "Send feedback" }).click(); }
  await p.getByRole("dialog", { name: "Send feedback" }).waitFor();
};
const SCREENS = [
  { name: "sign-in-phone", path: "/sign-in" },
  { name: "sign-in-phone-error", path: "/sign-in", run: async (p) => { await sendCode(p, "555 0123"); await p.locator(".error-box").waitFor(); } },
  { name: "sign-in-code", path: "/sign-in", run: async (p) => { await sendCode(p); await p.getByLabel("Digit 1 of 6").waitFor(); await p.getByLabel("Digit 1 of 6").fill("1"); await p.getByLabel("Digit 2 of 6").fill("2"); } },
  { name: "sign-in-code-error", path: "/sign-in", run: async (p) => { await sendCode(p); await p.getByLabel("Digit 1 of 6").fill("999999"); await p.locator(".error-box").waitFor(); } },
  { name: "sign-in-email", path: "/sign-in?method=email" },
  { name: "join-phone", path: "/join/sampleInviteCode" },
  { name: "join-phone-code", path: "/join/sampleInviteCode", run: async (p) => {
      await p.getByLabel("First name").fill("Casey"); await p.getByLabel("Last name").fill("Rider"); await p.getByLabel("13 to 17").check();
      await sendCode(p); await p.getByLabel("Digit 1 of 6").waitFor();
    } },
  { name: "feedback-footer", path: "/today", signedIn: true, sizes: ["phone"] },
  { name: "account-menu", path: "/today", signedIn: true, sizes: ["laptop"], run: async (p) => { await p.getByRole("button", { name: "Account menu" }).click(); } },
  { name: "feedback-sheet", path: "/today", signedIn: true, run: openSheet },
  { name: "feedback-sheet-filled", path: "/horses", signedIn: true, run: async (p, size) => {
      await openSheet(p, size);
      await p.getByLabel("What happened?").fill("Tapped Save on Ruby's page and the button spun for a minute.\nNothing saved.");
      await p.locator('dialog input[type="file"]').setInputFiles({ name: "IMG_2041.png", mimeType: "image/png", buffer: Buffer.from("89504e470d0a1a0a", "hex") });
    } },
  { name: "feedback-sent", path: "/today", signedIn: true, run: async (p, size) => {
      await openSheet(p, size);
      await p.getByLabel("What happened?").fill("Chat answer about feed was great.");
      await p.getByRole("dialog").getByRole("button", { name: "Send feedback" }).click();
      await p.getByText("Thanks. The HorseGPT team got it.").waitFor();
    } },
  { name: "admin-support-feedback", path: "/admin/support?status=feedback", signedIn: true },
  { name: "invite-only", path: "/today", signedIn: true, gate: true },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (ONLY && !ONLY.test(s.name)) continue;
    if (s.sizes && !s.sizes.includes(size)) continue;
    if (s.gate && !GATE) continue;
    const base = s.gate ? GATE : APP;
    const ctx = await browser.newContext({ ...opts, baseURL: base });
    if (s.signedIn) await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: base }]);
    const page = await ctx.newPage();
    await page.goto(s.path, { waitUntil: "networkidle" });
    if (s.run) await s.run(page, size);
    await page.waitForTimeout(300);
    const file = `${OUT}w1b-${s.name}-${size}.png`;
    await page.screenshot({ path: file });
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const v = r.violations.filter((x) => x.impact === "serious" || x.impact === "critical");
    if (v.length) bad++;
    console.log(`${v.length ? "AXE " : "ok  "} ${file}${v.length ? `  ${v.map((x) => `${x.id}(${x.nodes.length})`).join(" ")}` : ""}`);
    await ctx.close();
  }
}
await browser.close();
process.exit(bad ? 1 : 0);
