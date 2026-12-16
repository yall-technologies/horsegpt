// Dev-only: phone and laptop screenshots (with an accessibility check) of the barn team, assigned chores, reminders
// and the calendar link card. Setup:
//   MOCK_SUPABASE_PORT=55600 node scripts/mock-supabase.mjs &      (sample data from scripts/mock-w2a.mjs)
//   build, then start the app with NEXT_PUBLIC_SUPABASE_URL=http://localhost:55600 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock PORT=55601 npm run start
//   BASE_URL=http://localhost:55601 MOCK_SUPABASE=http://localhost:55600 OUT=... PREFIX=w2a [ONLY=regex] [CHROME=...] node scripts/screens-w2a.mjs
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:55601";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:55600";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "w2a";
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
mkdirSync(OUT, { recursive: true });
const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const setMode = (s) => fetch(`${MOCK}/__w2a?mode=${s.mode ?? "normal"}&as=${s.as ?? "owner"}`);

const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const invite = async (p) => {
  await p.getByLabel("Their email").fill("sample.helper@example.test");
  await p.getByRole("button", { name: "Make invite link" }).click();
  await p.getByLabel("Invite link").waitFor();
};

const SCREENS = [
  { name: "team", path: "/barn/team", full: true },
  { name: "team-change", path: "/barn/team", run: async (p) => { await p.getByRole("button", { name: /^Change Sample H/ }).click(); await p.waitForTimeout(250); } },
  { name: "team-invite-link", path: "/barn/team", run: async (p) => { await invite(p); await p.getByLabel("Invite link").scrollIntoViewIfNeeded(); } },
  { name: "team-staff-view", path: "/barn/team", as: "staff" },
  { name: "team-no-barn", path: "/barn/team", mode: "empty" },
  { name: "team-missing", path: "/barn/team", mode: "missing" },
  { name: "team-error", path: "/barn/team", mode: "fail" },
  { name: "join", path: "/barn/join/w2aInviteCode0001abcd", pre: async (p) => { await p.goto("/barn/team"); await invite(p); } },
  { name: "join-done", path: "/barn/join/w2aInviteCode0001abcd", pre: async (p) => { await p.goto("/barn/team"); await invite(p); }, run: async (p) => { await p.getByRole("button", { name: "Join the team" }).click(); await p.getByText("You're on the team.").waitFor(); } },
  { name: "join-bad-link", path: "/barn/join/not-a-real-code-at-all-0000" },
  { name: "chores", path: "/barn/team?tab=chores", full: true },
  { name: "chores-added", path: "/barn/team?tab=chores", run: async (p) => {
      await p.getByLabel("Chore", { exact: true }).fill("Sample evening feed");
      await p.getByRole("checkbox", { name: /Sample H\./ }).check();
      await p.getByRole("button", { name: "Add chore" }).click(); await p.getByText(/^Added "Sample evening feed"/).waitFor();
    } },
  { name: "assigned-to-me", path: "/barn/team?tab=mine" },
  { name: "assigned-to-me-empty", path: "/barn/team?tab=mine", mode: "empty" },
  { name: "assigned-done", path: "/barn/team?tab=mine", run: async (p) => { await p.getByRole("button", { name: /^Mark done: Check water/ }).click(); await p.getByText("Done", { exact: true }).first().waitFor(); } },
  { name: "reminders", path: "/reminders" },
  { name: "reminders-set", path: "/reminders", run: async (p) => { await p.getByLabel("Which date").selectOption({ index: 1 }); await p.getByRole("button", { name: "Set reminder" }).click(); await p.getByText("Reminder set.").waitFor(); } },
  { name: "reminders-dismissed", path: "/reminders", run: async (p) => { await p.getByRole("button", { name: /^Dismiss: Dash/ }).click(); await p.waitForTimeout(600); } },
  { name: "reminders-empty", path: "/reminders", mode: "empty" },
  { name: "reminders-missing", path: "/reminders", mode: "missing" },
  { name: "reminders-error", path: "/reminders", mode: "fail" },
  { name: "calendar-link", path: "/settings#calendar-link", full: true },
  { name: "calendar-link-on", path: "/settings", run: async (p) => { await p.getByRole("button", { name: "Turn on calendar link" }).click(); await p.getByLabel("Your calendar link", { exact: true }).waitFor(); await p.getByText("How to add it to Google Calendar").click(); await p.getByLabel("Your calendar link", { exact: true }).scrollIntoViewIfNeeded(); } },
  { name: "calendar-link-apple", path: "/settings", run: async (p) => { await p.getByRole("button", { name: "Turn on calendar link" }).click(); await p.getByLabel("Your calendar link", { exact: true }).waitFor(); await p.getByText("How to add it to Apple Calendar").click(); await p.getByText("How to add it to Apple Calendar").scrollIntoViewIfNeeded(); } },
  { name: "calendar-link-missing", path: "/settings", mode: "missing" },
];

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ["--no-sandbox"] } : {});
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (ONLY && !ONLY.test(s.name)) continue;
    await setMode(s);
    const ctx = await browser.newContext({ ...opts, baseURL: APP, timezoneId: "America/Chicago" });
    await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }, { name: "tz", value: "America/Chicago", url: APP }]);
    const page = await ctx.newPage();
    try {
      if (s.pre) await s.pre(page);
      await page.goto(s.path, { waitUntil: "networkidle" });
      if (s.run) await s.run(page);
      await page.waitForTimeout(300);
    } catch (e) { console.log(`RUN  ${s.name}-${size}: ${e.message.split("\n")[0]}`); bad++; }
    const file = `${OUT}/${PREFIX}-${s.name}-${size}.jpg`;
    if (s.full) await page.addStyleTag({ content: "body, body > div, .h-dvh { height: auto !important; overflow: visible !important; } main { overflow: visible !important; }" });
    await page.screenshot({ path: file, type: "jpeg", quality: 82, fullPage: Boolean(s.full) });
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const v = r.violations.map((x) => `${x.impact} ${x.id} (${x.nodes.length}): ${x.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
    const serious = r.violations.filter((x) => x.impact === "serious" || x.impact === "critical").length;
    bad += serious;
    console.log(`${serious ? "AXE " : "ok  "} ${file}${v.length ? "\n      " + v.join("\n      ") : ""}`);
    await ctx.close();
  }
}
await setMode({});
await browser.close();
console.log(bad ? `${bad} problems` : "axe: no serious or critical problems");
process.exit(bad ? 1 : 0);
