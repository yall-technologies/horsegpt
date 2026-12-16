import { test, expect, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { signUpMember, sql } from "./helpers";

// Learn: videos, a course, a quiz, news feeds, patterns, and Listen. Each flow clicks through, checks it was saved,
// then changes or removes it. Runs on the phone and laptop projects.
// CI: real local Supabase (migrations applied) + scripts/mock-services.mjs, which serves the sample feeds at /feeds/*.xml.
// Dev without Supabase: E2E_MOCK_SUPABASE=http://localhost:4011 (scripts/mock-supabase.mjs) and
// FEED_BASE=http://localhost:4011/__feeds. RECORD_DIR=/path saves one laptop video per flow.
const MOCK = process.env.E2E_MOCK_SUPABASE;
const FEED_BASE = process.env.FEED_BASE ?? "http://127.0.0.1:4010/feeds";

async function member(page: Page, admin = false) {
  if (MOCK) {
    await fetch(`${MOCK}/__learn?mode=empty&admin=${admin ? 1 : 0}`);
    const c = await (await fetch(`${MOCK}/__cookie`)).json();
    await page.context().addCookies([{ name: c.name, value: c.value, url: test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000" }]);
    return;
  }
  const email = await signUpMember(page, "learner");
  if (admin) await sql(`insert into horsegpt.admins (user_id) select id from auth.users where email = $1`, [email]);
}

// The browser's speech voice, replaced by a recorder so "Listen" can be checked without sound.
async function fakeSpeech(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __spoken: { text: string; rate: number }[] };
    w.__spoken = [];
    const timers: number[] = [];
    class Utter { text: string; rate = 1; lang = ""; onend: (() => void) | null = null; onerror: (() => void) | null = null; constructor(t: string) { this.text = t; } }
    const synth = {
      speak(u: Utter) { w.__spoken.push({ text: u.text, rate: u.rate }); timers.push(window.setTimeout(() => u.onend?.(), 400)); },
      cancel() { timers.splice(0).forEach((t) => clearTimeout(t)); },
      pause() {}, resume() {}, getVoices() { return []; },
    };
    Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
    Object.defineProperty(window, "SpeechSynthesisUtterance", { value: Utter, configurable: true });
  });
}
const spoken = (page: Page) => page.evaluate(() => (window as unknown as { __spoken: { text: string; rate: number }[] }).__spoken);

async function a11y(page: Page, label: string) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).exclude("iframe").analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.help}`)).toEqual([]);
}

const ytKey = () => randomUUID().replace(/-/g, "").slice(0, 11);

test.afterEach(async ({ page }, info: TestInfo) => {
  const dir = process.env.RECORD_DIR;
  if (!dir || info.project.name !== "laptop") return;
  const v = page.video();
  if (!v) return;
  mkdirSync(dir, { recursive: true });
  await page.close();
  await v.saveAs(`${dir}/ma-${info.title.split(":")[0].trim()}.webm`);
});
if (process.env.RECORD_DIR) test.use({ video: { mode: "on", size: { width: 1366, height: 900 } } });

test("videos: add by link, find it, save it to my list, edit it, remove it", async ({ page }) => {
  await member(page);
  await page.goto("/learn");
  await page.getByRole("link", { name: /Training videos/ }).click();
  await expect(page.getByRole("heading", { name: "No videos yet" })).toBeVisible();
  await a11y(page, "videos-empty");
  await page.getByRole("button", { name: "Add a video" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("YouTube or Vimeo link").fill("not a link");
  await expect(dlg.getByText("doesn't look like a YouTube or Vimeo video link")).toBeVisible();
  await dlg.getByLabel("YouTube or Vimeo link").fill(`https://youtu.be/${ytKey()}`);
  await expect(dlg.locator("iframe[src^='https://www.youtube-nocookie.com/embed/']")).toHaveCount(1);
  await dlg.getByLabel("Title").fill("Leading a young horse through a gate");
  await dlg.getByLabel("Discipline").selectOption("Groundwork");
  await dlg.getByLabel("Level").selectOption("beginner");
  await dlg.getByLabel(/Tags/).fill("young horse, manners");
  await dlg.getByRole("button", { name: "Add video" }).click();
  await expect(page).toHaveURL(/\/learn\/videos\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: "Leading a young horse through a gate" })).toBeVisible();
  await expect(page.locator("iframe[src^='https://www.youtube-nocookie.com/embed/']")).toHaveCount(1);
  await page.getByRole("button", { name: "Save to my list" }).click();
  await expect(page.getByRole("button", { name: "Saved to my list" })).toHaveAttribute("aria-pressed", "true");
  await a11y(page, "video");

  await page.getByRole("link", { name: "← Training videos" }).click();
  await page.getByLabel("Search videos").fill("manners");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("link", { name: "Leading a young horse through a gate" })).toBeVisible();
  await page.getByLabel("Search videos").fill("barrel pattern");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("heading", { name: "No videos match" })).toBeVisible();
  await page.getByRole("link", { name: "See all videos" }).click();
  await page.getByRole("link", { name: "My saved list" }).click();
  await expect(page.getByRole("link", { name: "Leading a young horse through a gate" })).toBeVisible();
  await page.getByRole("link", { name: "Leading a young horse through a gate" }).click();

  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByRole("dialog").getByLabel("Title").fill("Leading a young horse, part 1");
  await page.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Leading a young horse, part 1" })).toBeVisible();
  await page.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Tap again to remove" }).click();
  await expect(page).toHaveURL(/\/learn\/videos$/);
  await expect(page.getByRole("heading", { name: "No videos yet" })).toBeVisible();
});

test("course: start, listen, mark lessons done, pick up where I left off, finish with a certificate, start again", async ({ page }) => {
  await fakeSpeech(page);
  await member(page);
  await page.goto("/learn/courses");
  await a11y(page, "courses");
  await page.locator("li", { hasText: "Barn safety basics" }).getByRole("link", { name: "Start the course" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Approaching a horse" })).toBeVisible();
  await page.getByRole("button", { name: "Listen to this lesson" }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await page.getByRole("button", { name: /Speed 1 times/ }).click();
  await expect(page.getByRole("button", { name: /Speed 1.25 times/ })).toBeVisible();
  await page.getByRole("button", { name: "Stop" }).click();
  const said = await spoken(page);
  expect(said[0].text).toBe("A horse sees almost all the way around itself, but it has two blind spots: right in front of its nose and right behind its tail.");
  expect(said.some((s) => s.rate === 1.25)).toBe(true);
  await a11y(page, "lesson");

  await page.getByRole("button", { name: "Mark done and go on" }).click();
  await expect(page).toHaveURL(/barn-safety-basics\/2$/);
  await page.getByRole("button", { name: "Mark done and go on" }).click();
  await expect(page).toHaveURL(/barn-safety-basics\/3$/);
  await page.goto("/learn");
  await expect(page.getByText("Barn safety basics: lesson 3 of 5 · 40% done")).toBeVisible();
  await page.getByRole("link", { name: "Keep going" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Tying a horse" })).toBeVisible();
  await page.getByRole("button", { name: "Mark done and go on" }).click();
  await expect(page).toHaveURL(/barn-safety-basics\/4$/);
  await page.getByRole("button", { name: "Mark done and go on" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Fire safety" })).toBeVisible();
  await page.getByRole("button", { name: "Mark done and finish" }).click();
  await expect(page).toHaveURL(/\/learn\/courses\/barn-safety-basics$/);
  await expect(page.getByText("Course finished")).toBeVisible();
  await expect(page.getByText("5 of 5 lessons done")).toBeVisible();
  await a11y(page, "certificate");
  await page.getByRole("button", { name: "Start the course again" }).click();
  await page.getByRole("button", { name: "Tap again to clear your progress" }).click();
  await expect(page.getByText("0 of 5 lessons done")).toBeVisible();
});

test("quiz: answer every question, see the score and explanations, try again", async ({ page }) => {
  await member(page);
  await page.goto("/learn/quizzes");
  await page.locator("li", { hasText: "Horse care basics" }).getByRole("link", { name: "Start the quiz" }).click();
  await expect(page.getByText("Question 1 of 10")).toBeVisible();
  await a11y(page, "quiz");
  for (let i = 0; i < 10; i++) {
    await page.locator("fieldset button").nth(1).click();
    await expect(page.locator("fieldset button").nth(1)).toHaveAttribute("aria-pressed", "true");
    if (i < 9) await page.getByRole("button", { name: "Next question" }).click();
  }
  await page.getByRole("button", { name: "See my score" }).click();
  await expect(page.getByRole("heading", { name: "9 of 10" })).toBeVisible();
  await expect(page.getByText("Most adult horses drink about 5 to 15 gallons a day")).toBeVisible();
  await expect(page.getByText(/you picked “The V-shaped part|The answer is Pawing and looking at the flank/).first()).toBeVisible();
  await a11y(page, "quiz-result");
  await page.goto("/learn/quizzes");
  await expect(page.locator("li", { hasText: "Horse care basics" }).getByText("Best: 9 of 10")).toBeVisible();
  await page.locator("li", { hasText: "Horse care basics" }).getByRole("link", { name: "Try again" }).click();
  await expect(page.getByText("Question 1 of 10")).toBeVisible();
});

test("news: an admin adds feeds, members see headlines linking to the source, filter, pause, remove", async ({ page }) => {
  await member(page, true);
  const run = randomUUID().slice(0, 8);
  await page.goto("/learn/news");
  await expect(page.getByRole("heading", { name: "No news sources yet" }).or(page.getByRole("link", { name: "News sources" })).first()).toBeVisible();
  await page.goto("/learn/news/sources");
  await a11y(page, "news-sources");
  await page.getByLabel("Feed address").fill(`${FEED_BASE}/rss.xml?run=${run}`);
  await page.getByLabel("Discipline").selectOption("Horse care");
  await page.getByRole("button", { name: "Add source" }).click();
  await expect(page.getByText("Added: Sample Horse News.")).toBeVisible();
  await page.getByLabel("Feed address").fill(`${FEED_BASE}/podcast.xml?run=${run}`);
  await page.getByLabel("Name (optional)").fill(`Sample Barn Podcast ${run}`);
  await page.getByLabel("Kind").selectOption("podcast");
  await page.getByRole("button", { name: "Add source" }).click();
  await expect(page.getByText(`Added: Sample Barn Podcast ${run}.`)).toBeVisible();

  await page.goto("/learn/news");
  const story = page.getByRole("link", { name: /Winter feeding: hay first & water always/ }).first();
  await expect(story).toHaveAttribute("href", "https://news.example.test/winter-feeding");
  await expect(story).toHaveAttribute("target", "_blank");
  await expect(page.getByRole("link", { name: /Episode 12: Hoof care through the seasons/ }).first()).toHaveAttribute("href", "https://podcast.example.test/episodes/12");
  await a11y(page, "news");
  await page.getByRole("navigation", { name: "Kind" }).getByRole("link", { name: "Podcasts" }).click();
  await expect(page.getByRole("link", { name: /Winter feeding/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Episode 12/ }).first()).toBeVisible();

  await page.goto("/learn/news/sources");
  const pod = page.locator("li", { hasText: `Sample Barn Podcast ${run}` });
  await pod.getByRole("button", { name: "Pause" }).click();
  await expect(pod.getByText("Paused", { exact: true })).toBeVisible();
  await pod.getByRole("button", { name: "Remove" }).click();
  await pod.getByRole("button", { name: "Tap again to remove" }).click();
  await expect(page.locator("li", { hasText: `Sample Barn Podcast ${run}` })).toHaveCount(0);
  const news = page.locator("li", { hasText: `rss.xml?run=${run}` });
  await news.getByRole("button", { name: "Remove" }).click();
  await news.getByRole("button", { name: "Tap again to remove" }).click();
  await expect(page.locator("li", { hasText: `rss.xml?run=${run}` })).toHaveCount(0);
});

test("patterns: practise a sample with the caller, copy it, build my own, edit it, remove it", async ({ page }) => {
  await fakeSpeech(page);
  await member(page);
  await page.goto("/learn/patterns");
  await expect(page.getByRole("heading", { name: "No patterns of your own yet" })).toBeVisible();
  await a11y(page, "patterns");
  await page.getByRole("link", { name: "Sample walk-trot test (20x40)" }).click();
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page.getByText("At A, trot. Enter working trot.").first()).toBeVisible();
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page.getByText("At X, halt. Halt and salute, then proceed in working trot.").first()).toBeVisible();
  expect((await spoken(page)).map((s) => s.text)).toEqual(["At A, trot. Enter working trot.", "At X, halt. Halt and salute, then proceed in working trot."]);
  await a11y(page, "pattern-player");
  await page.getByRole("link", { name: "Make my own copy" }).click();
  await expect(page.getByLabel("Name")).toHaveValue("Sample walk-trot test (20x40) (my copy)");
  await page.getByRole("button", { name: "Save pattern" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sample walk-trot test (20x40) (my copy)" })).toBeVisible();

  await page.goto("/learn/patterns/new");
  await page.getByLabel("Name").fill("My cone warm-up");
  await page.getByLabel("Arena").selectOption("western");
  await page.getByLabel("What to do").first().fill("Walk in on a loose rein");
  await page.getByRole("button", { name: "Add a step" }).click();
  await page.getByLabel("Cone").nth(1).selectOption("C1");
  await page.getByLabel("Gait").nth(1).selectOption("lope");
  await page.getByLabel("What to do").nth(1).fill("Lope a circle right");
  await a11y(page, "pattern-builder");
  await page.getByRole("button", { name: "Save pattern" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "My cone warm-up" })).toBeVisible();
  await page.getByRole("button", { name: "Next step" }).click();
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page.getByText("At cone 1, lope. Lope a circle right.").first()).toBeVisible();

  await page.getByRole("link", { name: "Edit" }).click();
  await page.getByLabel("Name").fill("My cone warm-up, short");
  await page.getByRole("button", { name: "Save pattern" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "My cone warm-up, short" })).toBeVisible();
  await page.goto("/learn/patterns");
  await expect(page.getByRole("link", { name: "My cone warm-up, short" })).toBeVisible();
  await page.getByRole("link", { name: "My cone warm-up, short" }).click();
  await page.getByRole("button", { name: "Remove pattern" }).click();
  await page.getByRole("button", { name: "Tap again to remove" }).click();
  await expect(page).toHaveURL(/\/learn\/patterns$/);
  await expect(page.getByRole("link", { name: "My cone warm-up, short" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Sample walk-trot test (20x40) (my copy)" })).toBeVisible();
});

test("listen: chat answers and help text can be read aloud", async ({ page }) => {
  await fakeSpeech(page);
  await member(page);
  if (MOCK) {
    const chats: { id: string; title: string }[] = await (await fetch(`${MOCK}/rest/v1/rpc/chat_list`, { method: "POST" })).json();
    await page.goto(`/chat/${chats.find((c) => c.title === "Early signs of colic")!.id}`);
  } else {
    await page.getByLabel("Your question").fill("Tell me about Guns R For Thunder");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByRole("link", { name: /Source 1: GUNS R FOR THUNDER/ })).toBeVisible({ timeout: 30_000 });
  }
  await page.getByRole("button", { name: "Listen to this answer" }).last().click();
  await expect(page.getByRole("button", { name: "Pause reading" })).toBeVisible();
  await page.getByRole("button", { name: "Stop reading" }).click();
  const said = (await spoken(page)).map((s) => s.text).join(" ");
  expect(said).toMatch(MOCK ? /Early colic signs are often small changes in behavior\./ : /GUNS R FOR THUNDER is a Quarter Horse foaled in 2016\./);
  expect(said).not.toMatch(/\[\d\]|\*\*|follow-ups/);
  await page.goto("/help");
  await page.getByRole("button", { name: "Listen: How to join" }).click();
  await expect.poll(async () => (await spoken(page)).map((s) => s.text).join(" ")).toMatch(/HorseGPT is invite only\./);
});
