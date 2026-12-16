import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, signUpMember, sql } from "./helpers";

// Wave 5 Learn flows on the real database: take a course (read a lesson, mark it done, see progress, take the quiz,
// score saved), learn a pattern (add it with steps, practise mode steps through), look up a word in the glossary,
// and watch a linked video. Starter courses, quizzes and glossary words come from the Learn migration.

async function userId(email: string) {
  const [r] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  return r.id;
}

test("take a course: read a lesson, mark it done, see progress, take the quiz and keep the score", async ({ page }) => {
  const email = await signUpMember(page, "learner");
  await page.goto("/learn");
  await checkA11y(page, "learn");
  await page.getByRole("link", { name: /Barrel racing basics/ }).first().click();
  await expect(page).toHaveURL(/\/learn\/courses\/barrel-racing-basics$/);
  await expect(page.getByText("0 of 5 lessons done")).toBeVisible();
  await checkA11y(page, "course");

  await page.getByRole("link", { name: "Start the course" }).click();
  await expect(page).toHaveURL(/\/the-cloverleaf-pattern$/);
  await expect(page.getByRole("heading", { name: "The cloverleaf pattern" })).toBeVisible();
  await checkA11y(page, "lesson");
  await page.getByRole("button", { name: "Mark as done" }).click();
  await expect(page.getByText("You finished this lesson.")).toBeVisible();

  await page.goto("/learn/courses/barrel-racing-basics");
  await expect(page.getByText("1 of 5 lessons done")).toBeVisible();
  const done = await sql<{ n: string }>(`select count(*) as n from horsegpt.learn_progress where user_id = $1 and done_at is not null`, [await userId(email)]);
  expect(Number(done[0].n)).toBe(1);

  await page.getByRole("link", { name: "Take the quiz" }).click();
  await expect(page).toHaveURL(/\/learn\/quiz\//);
  await checkA11y(page, "quiz");
  await page.getByLabel("Three", { exact: true }).check();
  await page.getByLabel("Left, then left").check();
  await page.getByLabel("It gathers itself and shortens its stride to turn").check();
  await page.getByLabel("The space left between the horse and the barrel at the start of the turn").check();
  await page.getByLabel("Ask your vet to check for pain").check();
  await page.getByRole("button", { name: "Check my answers" }).click();
  await expect(page).toHaveURL(/attempt=/);
  await expect(page.getByText("5 of 5", { exact: true })).toBeVisible();
  await checkA11y(page, "quiz-result");
  const saved = await sql<{ score: number; total: number }>(
    `select score, total from horsegpt.learn_quiz_attempts where user_id = $1`, [await userId(email)]);
  expect(saved).toEqual([{ score: 5, total: 5 }]);
});

test("learn a pattern: add it with my own steps and practise it one step at a time", async ({ page }) => {
  await signUpMember(page, "patterns");
  const name = `Sample warm-up pattern ${randomUUID().slice(0, 6)}`;
  await page.goto("/learn/new?kind=pattern");
  await checkA11y(page, "new-pattern");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Steps, one per line, in your own words").fill("Walk a big circle left\nTrot across the diagonal\nHalt at the gate and stand");
  await page.getByRole("button", { name: "Save pattern" }).click();
  await expect(page).toHaveURL(/\/learn\/patterns\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await checkA11y(page, "pattern");

  await page.getByRole("button", { name: "Start practising" }).click();
  await expect(page.getByText("Step 1 of 3")).toBeVisible();
  await expect(page.getByText("Walk a big circle left").first()).toBeVisible();
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page.getByText("Step 2 of 3")).toBeVisible();
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page.getByText("Step 3 of 3")).toBeVisible();
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByText(`You finished ${name}.`)).toBeVisible();
  await checkA11y(page, "pattern-practise-done");
  const rows = await sql<{ steps: string[]; status: string }>(`select steps, status from horsegpt.learn_patterns where title = $1`, [name]);
  expect(rows).toEqual([{ steps: ["Walk a big circle left", "Trot across the diagonal", "Halt at the gate and stand"], status: "draft" }]);
});

test("look up a horse word in the glossary", async ({ page }) => {
  await signUpMember(page, "glossary");
  await page.goto("/learn/glossary");
  await checkA11y(page, "glossary");
  await page.getByLabel("Search horse words").fill("furlong");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/q=furlong/);
  await expect(page.getByText(/An eighth of a mile/)).toBeVisible();
  await checkA11y(page, "glossary-search");
});

test("watch a video: add a YouTube link and it plays in the page", async ({ page }) => {
  await signUpMember(page, "videos");
  const title = `Sample slow work ${randomUUID().slice(0, 6)}`;
  await page.goto("/learn/new?kind=video");
  await checkA11y(page, "new-video");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Video link").fill("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  await page.getByRole("button", { name: "Save video" }).click();
  await expect(page).toHaveURL(/\/learn\/videos\/[0-9a-f-]{36}$/);
  const frame = page.locator(`iframe[title="${title}"]`);
  await expect(frame).toBeVisible();
  await expect(frame).toHaveAttribute("src", /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
  await checkA11y(page, "video");
});
