// Dev-only: phone and laptop screenshots + axe for the Wave 5 Learn screens (courses, lessons, quizzes, glossary,
// patterns, videos, voice notes). Same setup as scripts/screens-r8.mjs (mock-supabase.mjs + mock-services.mjs, app built against them):
//   BASE_URL=http://localhost:3811 MOCK_SUPABASE=http://localhost:4812 OUT=/path PREFIX=w5learn node scripts/screens-w5-learn.mjs [name-filter]
// Sample data: scripts/mock-w5/learn.mjs (GET /__w5learn?mode=normal|empty|missing|fail).
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";

const APP = process.env.BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:4011";
const OUT = process.env.OUT ?? "screens";
const PREFIX = process.env.PREFIX ?? "w5learn";
const ONLY = process.argv[2] ? new RegExp(process.argv[2]) : null;
mkdirSync(OUT, { recursive: true });
const cookie = await (await fetch(`${MOCK}/__cookie`)).json();
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const quiz = (n) => `a1e40000-0000-4000-8100-${String(n).padStart(12, "0")}`;
const SCREENS = [
  // courses
  { name: "learn", path: "/learn", full: true },
  { name: "learn-topic", path: "/learn?topic=health" },
  { name: "learn-empty", path: "/learn", mode: "empty" },
  { name: "learn-off", path: "/learn", mode: "missing" },
  { name: "learn-error", path: "/learn", mode: "fail" },
  { name: "course", path: "/learn/courses/barrel-racing-basics", full: true },
  { name: "course-mine", path: "/learn/courses/barn-rules-at-cedar-draw", full: true },
  { name: "course-missing", path: "/learn/courses/no-such-course" },
  { name: "lesson", path: "/learn/courses/barrel-racing-basics/rating-and-the-pocket", full: true },
  { name: "lesson-audio", path: "/learn/courses/barn-rules-at-cedar-draw/gates-and-turnout", full: true },
  { name: "lesson-video", path: "/learn/courses/barn-rules-at-cedar-draw/arena-schedule", full: true },
  // quizzes
  { name: "quiz", path: `/learn/quiz/${quiz(1)}`, full: true },
  { name: "quiz-picked", path: `/learn/quiz/${quiz(1)}`, bottom: true, run: async (page) => {
      await page.getByLabel("Three").check();
      await page.getByLabel("Left, then left").check();
    } },
  { name: "quiz-result", path: `/learn/quiz/${quiz(3)}?attempt=73000000-0000-4000-8000-000000000001`, full: true },
  { name: "quiz-glossary", path: `/learn/quiz/${quiz(7)}` },
  // glossary
  { name: "glossary", path: "/learn/glossary" },
  { name: "glossary-search", path: "/learn/glossary?q=pocket" },
  { name: "glossary-letter", path: "/learn/glossary?letter=B" },
  { name: "glossary-none", path: "/learn/glossary?q=zzzz" },
  { name: "glossary-empty", path: "/learn/glossary", mode: "empty" },
  { name: "glossary-error", path: "/learn/glossary", mode: "fail" },
  // patterns
  { name: "patterns", path: "/learn/patterns" },
  { name: "patterns-empty", path: "/learn/patterns", mode: "empty" },
  { name: "pattern", path: "/learn/patterns/a1e40000-0000-4000-8300-000000000001", full: true },
  { name: "pattern-mine", path: "/learn/patterns/70000000-0000-4000-8000-000000000003", full: true },
  { name: "pattern-practise", path: "/learn/patterns/a1e40000-0000-4000-8300-000000000001", run: async (page) => {
      await page.getByRole("button", { name: "Start practising" }).click();
      await page.getByRole("button", { name: "Next step" }).click();
    } },
  // videos
  { name: "videos", path: "/learn/videos" },
  { name: "videos-empty", path: "/learn/videos", mode: "empty" },
  { name: "video", path: "/learn/videos/71000000-0000-4000-8000-000000000001" },
  { name: "video-mine", path: "/learn/videos/71000000-0000-4000-8000-000000000003", full: true },
  // make something
  { name: "new", path: "/learn/new" },
  { name: "new-course", path: "/learn/new?kind=course", full: true },
  { name: "new-pattern", path: "/learn/new?kind=pattern", full: true },
  { name: "new-video", path: "/learn/new?kind=video", full: true },
  // voice notes
  { name: "voice", path: "/learn/voice", full: true },
  { name: "voice-empty", path: "/learn/voice", mode: "empty" },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome" });
let bad = 0;
for (const [size, opts] of Object.entries(SIZES)) {
  for (const s of SCREENS) {
    if (ONLY && !ONLY.test(s.name)) continue;
    await fetch(`${MOCK}/__w5learn?mode=${s.mode ?? "normal"}`);
    const ctx = await browser.newContext({ ...opts, baseURL: APP });
    await ctx.addCookies([{ name: cookie.name, value: cookie.value, url: APP }]);
    const page = await ctx.newPage();
    await page.goto(s.path, { waitUntil: "networkidle" });
    if (s.run) { try { await s.run(page); } catch (e) { bad++; console.log(`STEP FAIL ${s.name}-${size}: ${String(e.message).split("\n")[0]}`); } }
    if (s.bottom) await page.evaluate(() => { const m = document.querySelector("main"); if (m) m.scrollTop = m.scrollHeight; });
    await page.waitForTimeout(300);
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
await fetch(`${MOCK}/__w5learn?mode=normal`);
await browser.close();
console.log(bad ? `${bad} serious/critical axe problems` : "axe: no serious or critical problems");
process.exit(bad ? 1 : 0);
