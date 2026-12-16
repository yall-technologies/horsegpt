// Dev-only: phone and laptop screenshots of the Learn screens with an accessibility check (axe) on each.
//   MOCK_SUPABASE_PORT=55421 node scripts/mock-supabase.mjs &      (Learn sample data from scripts/mock-learn.mjs)
//   npm run build && PORT=55422 NEXT_PUBLIC_SUPABASE_URL=http://localhost:55421 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock LEARN_FEEDS_ALLOW_LOCAL=1 npm run start
//   BASE_URL=http://localhost:55422 MOCK_SUPABASE=http://localhost:55421 OUT=/path PREFIX=ma [ONLY=regex] node scripts/screens-learn.mjs
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "ma";
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
mkdirSync(OUT, { recursive: true });

const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const learn = (mode, admin = false) => fetch(`${MOCK}/__learn?mode=${mode}&admin=${admin ? 1 : 0}`);
const rest = async (path, init) => (await fetch(`${MOCK}/rest/v1/${path}`, init)).json();

async function finishPedigree() {
  const [c] = await rest("learn_courses?slug=eq.reading-a-pedigree");
  const lessons = await rest(`learn_lessons?course_id=eq.${c.id}`);
  for (const [i, l] of lessons.entries()) {
    await rest("learn_lesson_progress", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: "00000000-0000-4000-8000-000000000001", lesson_id: l.id, course_id: c.id, opened_at: new Date(Date.now() - (5 - i) * 86_400_000).toISOString(), done_at: new Date(Date.now() - (5 - i) * 86_400_000).toISOString() }) });
  }
}
const firstId = async (table, filter = "") => (await rest(`${table}?${filter}`))[0]?.id;

const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};

const SCREENS = [
  { name: "learn", path: "/learn" },
  { name: "learn-missing", path: "/learn", mode: "missing" },
  { name: "videos", path: "/learn/videos" },
  { name: "videos-full", path: "/learn/videos", full: true, only: "laptop" },
  { name: "videos-saved", path: "/learn/videos?list=saved" },
  { name: "videos-search", path: "/learn/videos?q=lead+changes" },
  { name: "videos-empty", path: "/learn/videos", mode: "empty" },
  { name: "videos-missing", path: "/learn/videos", mode: "missing" },
  { name: "videos-error", path: "/learn/videos", mode: "fail" },
  { name: "video-add", path: "/learn/videos?add=1", run: async (p) => {
      await p.getByLabel("YouTube or Vimeo link").fill("https://vimeo.com/76979871");
      await p.getByLabel("Title").fill("Sample: softening at the poll");
    } },
  { name: "video", path: async () => `/learn/videos/${await firstId("learn_videos", "order=created_at.desc")}` },
  { name: "courses", path: "/learn/courses" },
  { name: "course", path: "/learn/courses/barn-safety-basics" },
  { name: "lesson", path: "/learn/courses/barn-safety-basics/3" },
  { name: "lesson-full", path: "/learn/courses/barn-safety-basics/3", full: true, only: "phone" },
  { name: "course-certificate", path: "/learn/courses/reading-a-pedigree", before: finishPedigree },
  { name: "courses-empty", path: "/learn/courses", mode: "empty" },
  { name: "quizzes", path: "/learn/quizzes" },
  { name: "quiz", path: "/learn/quizzes/colors-and-markings", run: async (p) => { await p.getByRole("button", { name: /Bay$/ }).click(); } },
  { name: "quiz-result", path: "/learn/quizzes/colors-and-markings", run: async (p) => {
      for (let i = 0; i < 10; i++) {
        await p.locator("fieldset button").nth(i % 3 === 0 ? 0 : 1).click();
        if (i < 9) await p.getByRole("button", { name: "Next question" }).click();
      }
      await p.getByRole("button", { name: "See my score" }).click();
      await p.getByRole("heading", { name: /of 10/ }).waitFor();
    } },
  { name: "news", path: "/learn/news" },
  { name: "news-podcasts", path: "/learn/news?kind=podcast" },
  { name: "news-empty", path: "/learn/news", mode: "empty" },
  { name: "news-sources", path: "/learn/news/sources", admin: true },
  { name: "news-sources-member", path: "/learn/news/sources" },
  { name: "patterns", path: "/learn/patterns" },
  { name: "patterns-empty", path: "/learn/patterns", mode: "empty" },
  { name: "pattern-dressage", path: async () => `/learn/patterns/${(await rest("learn_patterns?arena=eq.dressage-20x40"))[0].id}`, run: async (p) => {
      await p.evaluate(() => document.querySelector("main")?.scrollTo(0, 0));
      for (let i = 0; i < 5; i++) await p.getByRole("button", { name: "Next step" }).click();
      await p.waitForTimeout(2600);
    } },
  { name: "pattern-60", path: async () => `/learn/patterns/${(await rest("learn_patterns?arena=eq.dressage-20x60"))[0].id}`, only: "laptop" },
  { name: "pattern-western", path: async () => `/learn/patterns/${(await rest("learn_patterns?arena=eq.western&owner_id=is.null"))[0].id}`, run: async (p) => {
      for (let i = 0; i < 3; i++) await p.getByRole("button", { name: "Next step" }).click();
      await p.waitForTimeout(2600);
    } },
  { name: "pattern-new", path: "/learn/patterns/new", run: async (p) => {
      await p.getByLabel("Name").fill("My walk-trot practice");
      await p.getByLabel("What to do").first().fill("Enter at a working trot");
      await p.getByRole("button", { name: "Add a step" }).click();
      await p.getByLabel("Letter").nth(1).selectOption("X");
      await p.getByLabel("Gait").nth(1).selectOption("halt");
      await p.getByLabel("What to do").nth(1).fill("Halt and salute");
    } },
  { name: "help-listen", path: "/help", only: "phone" },
];

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (s.only && s.only !== size) continue;
    if (ONLY && !ONLY.test(s.name)) continue;
    await learn(s.mode ?? "normal", s.admin);
    if (s.before) await s.before();
    const ctx = await browser.newContext({ ...opts, baseURL: APP, timezoneId: "America/Chicago" });
    await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }, { name: "tz", value: "America/Chicago", url: APP }]);
    const page = await ctx.newPage();
    const path = typeof s.path === "function" ? await s.path() : s.path;
    await page.goto(path, { waitUntil: "networkidle" });
    if (s.run) await s.run(page);
    await page.waitForTimeout(300);
    const file = `${OUT}/${PREFIX}-${s.name}-${size}.jpg`;
    if (s.full) await page.addStyleTag({ content: "body, body > div, .h-dvh { height: auto !important; overflow: visible !important; } main { overflow: visible !important; }" });
    await page.screenshot({ path: file, type: "jpeg", quality: 82, fullPage: Boolean(s.full) });
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).exclude("iframe").analyze();
    const v = r.violations.map((x) => `${x.impact} ${x.id} (${x.nodes.length}): ${x.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
    const serious = r.violations.filter((x) => x.impact === "serious" || x.impact === "critical").length;
    bad += serious;
    console.log(`${serious ? "AXE " : "ok  "} ${file}${v.length ? "\n      " + v.join("\n      ") : ""}`);
    await ctx.close();
  }
}
await learn("normal");
await browser.close();
console.log(bad ? `${bad} serious/critical axe problems` : "axe: no serious or critical problems");
process.exit(bad ? 1 : 0);
