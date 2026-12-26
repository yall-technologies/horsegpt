import path from "node:path";
import { test, expect } from "@playwright/test";
import { checkA11y, pageAlert, signUpMember, sql } from "./helpers";

// A video on a horse, tied to the result it shows, and watched from the horse's story.
test.setTimeout(100_000);
test.use({ actionTimeout: 15_000 });

test("add a video, put it on a result, and watch it from the story", async ({ browser }) => {
  const page = await (await browser.newContext(test.info().project.use)).newPage();
  const email = await signUpMember(page, "video");
  const [{ id: me }] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  const [{ id }] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, barn_name) values ($1, 'Sample Quick Turn', 'Quick') returning id`, [me]);
  const [{ id: result }] = await sql<{ id: string }>(`insert into horsegpt.results (animal_id, horse_name, event_id, class_id, place, time_text, recorded_by)
    select $1, 'Sample Quick Turn', c.event_id, c.id, 1, '15.234', $2 from horsegpt.classes c join horsegpt.events e on e.id = c.event_id where e.starts_on is not null limit 1 returning id`, [id, me]);
  await page.goto(`/horses/a-${id}?tab=photos`, { waitUntil: "networkidle" });
  await page.getByText("Add a video", { exact: true }).click();
  await page.getByRole("button", { name: "Add video" }).click();
  await expect(pageAlert(page)).toContainText("Pick a video first");
  await page.getByLabel("Video", { exact: true }).setInputFiles(path.join(__dirname, "../fixtures/ride-2s.mp4"));
  await page.getByRole("button", { name: "Add video" }).click();
  await expect(pageAlert(page)).toContainText("Type what the video shows", { timeout: 20_000 });
  await page.getByLabel("What it shows").fill("Finals run");
  await page.getByRole("button", { name: "Add video" }).click();
  const videos = page.getByTestId("horse-videos");
  await expect(videos).toContainText("Finals run", { timeout: 20_000 });

  await videos.getByText("Change", { exact: true }).click();
  await videos.getByLabel("Result it shows").selectOption(result);
  await videos.getByRole("button", { name: "Save result" }).click();
  await expect(videos).toContainText("The video is on that result", { timeout: 20_000 });
  await expect(videos.getByRole("link", { name: /Finals run/ }), "the line names the result").toContainText("Place 1");
  await checkA11y(page, "horse-videos");
  await page.screenshot({ path: test.info().outputPath("horse-videos.png"), fullPage: true });

  await page.goto(`/horses/a-${id}?tab=story&show=result`, { waitUntil: "networkidle" });
  const story = page.getByTestId("horse-story");
  await expect(story.getByRole("listitem")).toHaveCount(1);
  await story.getByRole("link", { name: /^Watch the video/ }).click();
  await expect(page.locator("video").first()).toHaveAttribute("src", /\/records\//, { timeout: 20_000 });
});
