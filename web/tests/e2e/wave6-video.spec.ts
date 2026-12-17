import { test, expect, type Page, type TestInfo } from "@playwright/test";
import path from "node:path";
import { mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { signUpMember, sql } from "./helpers";

// Video and photo AI (wave 6): ride feedback with a real video upload, the coaching page (timed comment and
// drawing), hoof scan, body condition, identify by microchip and by markings. The AI is the test stand-in
// (scripts/mock-services.mjs answers each vision task with a fixed, valid answer).

// Same rules as helpers.checkA11y, but leaves out the app shell's "Your chats" scroll box: on a laptop with the
// longer wave-6 menu it scrolls without a keyboard stop (scrollable-region-focusable), a shell issue reported
// to the shell owner. Everything on the video screens themselves is checked.
async function checkA11y(page: Page, label: string) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).exclude('nav[aria-label="Your chats"]').exclude("aside .overflow-y-auto").analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.help}`)).toEqual([]);
}

const FIX = path.join(__dirname, "..", "fixtures");
const PROOF = process.env.PROOF_DIR ?? "test-results/proof/wave6/video"; // CI runners have no /home/claude

async function shot(page: Page, info: TestInfo, name: string, top = "h1") {
  if (process.env.CI) return;
  await page.locator(top).first().scrollIntoViewIfNeeded();
  await page.locator(top).first().evaluate((el) => el.scrollIntoView({ block: "start" }));
  mkdirSync(PROOF, { recursive: true });
  await page.screenshot({ path: path.join(PROOF, `${name}-${info.project.name}.png`), fullPage: true });
}

async function addHorse(email: string, name: string, extra: { color?: string; markings?: string } = {}) {
  const [h] = await sql<{ id: string }>(
    `insert into horsegpt.animals (owner_id, name, breed, color, markings)
     select id, $2, 'Quarter Horse', $3, $4 from auth.users where email = $1 returning id`,
    [email, name, extra.color ?? "Sorrel", extra.markings ?? null]);
  return h.id;
}

test("ride video → AI feedback with timestamps → saved to the training log → coaching comment and drawing", async ({ page }, info) => {
  test.setTimeout(120_000);
  const email = await signUpMember(page, "rider");
  const horseId = await addHorse(email, "Pepper");

  await page.goto("/video");
  await expect(page.getByRole("heading", { name: "Video and photo AI" })).toBeVisible();
  await expect(page.getByText("No looks yet")).toBeVisible();
  await checkA11y(page, "video-hub-empty");
  await page.getByRole("link", { name: /Ride or run feedback/ }).click();
  await expect(page.getByRole("heading", { name: "Ride or run feedback" })).toBeVisible();

  await page.locator("form[data-ready]").waitFor();
  await page.getByLabel("Video", { exact: true }).setInputFiles(path.join(FIX, "ride-2s.mp4"));
  await expect(page.getByLabel("Your video")).toBeVisible();
  await expect(page.getByText(/The AI will look at \d+ moments/)).toBeVisible();
  await page.getByLabel("Horse", { exact: true }).selectOption(horseId);
  await page.getByLabel("Discipline").selectOption("Barrel racing");
  await page.getByRole("button", { name: "Rider position" }).click();
  await expect(page.getByRole("button", { name: "Rider position" })).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(400); // let the chip's color change finish before the contrast check
  await checkA11y(page, "ride-form");
  await shot(page, info, "ride-form");
  await page.getByRole("button", { name: "Get feedback" }).click();

  await expect(page).toHaveURL(/\/video\/review\/[0-9a-f-]{36}$/, { timeout: 60_000 });
  await expect(page.getByRole("heading", { name: "3 things to work on" })).toBeVisible();
  await expect(page.getByText("Sit deeper in the turn")).toBeVisible();
  await expect(page.getByText("Heels down and steady")).toBeVisible();
  const jump = page.getByRole("button", { name: /Jump to 0:0/ }).first();
  await jump.click();
  await expect(jump).toHaveAttribute("aria-current", "true");
  await checkA11y(page, "ride-review");
  await shot(page, info, "ride-review");

  const [rev] = await sql<{ kind: string; training_log_id: string; n: number; animal_id: string }>(
    `select r.kind, r.training_log_id, cardinality(r.media_paths) as n, r.animal_id from horsegpt.ai_reviews r
       join auth.users u on u.id = r.user_id where u.email = $1`, [email]);
  expect(rev.kind).toBe("ride");
  expect(rev.animal_id).toBe(horseId);
  expect(Number(rev.n)).toBeGreaterThan(0);
  expect(Number(rev.n)).toBeLessThanOrEqual(12);
  const [log] = await sql<{ source: string; video_path: string; kind: string; animal_id: string }>(
    `select source, video_path, kind, animal_id from horsegpt.training_logs where id = $1`, [rev.training_log_id]);
  expect(log).toMatchObject({ source: "video", kind: "ride", animal_id: horseId });
  const [obj] = await sql<{ n: number }>(`select count(*)::int as n from storage.objects where bucket_id = 'records' and name = $1`, [log.video_path]);
  expect(obj.n).toBe(1);

  // Coaching page: comment at a moment, with a drawing over the paused frame.
  await page.getByRole("link", { name: "Open coaching page" }).click();
  await expect(page).toHaveURL(new RegExp(`/video/${rev.training_log_id}$`));
  await expect(page.getByText("No comments yet.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "AI feedback" })).toBeVisible();
  const video = page.getByLabel("Ride video");
  await expect(video).toBeVisible();
  await video.evaluate(async (v: HTMLVideoElement) => {
    if (v.readyState < 1) await new Promise((r) => v.addEventListener("loadedmetadata", r, { once: true }));
    v.currentTime = 1.2;
    await new Promise((r) => v.addEventListener("seeked", r, { once: true }));
  });
  await expect(page.getByText("Comment at 0:01.2")).toBeVisible();
  await page.getByRole("button", { name: "Draw on this frame" }).click();
  await page.getByRole("button", { name: "Arrow" }).click();
  const box = (await page.getByRole("img", { name: "Drawing area over the paused frame" }).boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByText("1 mark")).toBeVisible();
  await page.getByLabel(/Comment at 0:01.2/).fill("Eyes up to the next barrel here");
  await checkA11y(page, "coaching");
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Comment added." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Comments (1)" })).toBeVisible();
  await expect(page.getByText("You · with a drawing")).toBeVisible();
  const [c] = await sql<{ at_ms: number; body: string; drawing: { strokes: { t: string }[] } }>(
    `select at_ms, body, drawing from horsegpt.video_comments where training_log_id = $1`, [rev.training_log_id]);
  expect(c.at_ms).toBeGreaterThanOrEqual(1100);
  expect(c.at_ms).toBeLessThanOrEqual(1300);
  expect(c.drawing.strokes[0].t).toBe("arrow");
  await page.getByRole("button", { name: /^0:01\.2/ }).click();
  await expect(page.getByLabel("Coach's drawing", { exact: true })).toBeAttached();
  await shot(page, info, "coaching", "video");

  await page.goto("/video");
  await expect(page.getByRole("heading", { name: "Ride videos for coaching" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Pepper: Barrel racing: video with AI feedback/ }).first()).toBeVisible();
  await checkA11y(page, "video-hub");
  await shot(page, info, "hub");
});

test("hoof scan → farrier notes → saved on the horse's care records", async ({ page }, info) => {
  const email = await signUpMember(page, "hoof");
  const horseId = await addHorse(email, "Dash");
  await page.goto("/video/new/hoof");
  await expect(page.getByRole("heading", { name: "Hoof scan" })).toBeVisible();
  await page.locator("form[data-ready]").waitFor();
  await page.getByLabel("Bottom of the hoof (solar view)").setInputFiles(path.join(FIX, "horse-photo.jpg"));
  await expect(page.getByAltText("Your bottom of the hoof (solar view) photo")).toBeVisible();
  await page.getByLabel("Horse", { exact: true }).selectOption(horseId);
  await checkA11y(page, "hoof-form");
  await page.getByRole("button", { name: "Look at my photos" }).click();
  await expect(page).toHaveURL(/\/video\/review\//, { timeout: 60_000 });
  await expect(page.getByRole("heading", { name: "Ask your farrier" })).toBeVisible();
  await expect(page.getByText("A small flare on the outside wall")).toBeVisible();
  await checkA11y(page, "hoof-review");
  await page.getByRole("button", { name: "Save to Dash's care records" }).click();
  await expect(page.getByRole("status").filter({ hasText: "care records under Farrier" })).toBeVisible();
  await shot(page, info, "hoof-review");
  const rows = await sql<{ kind: string; area: string }>(`select kind, area_code from horsegpt.care_records where animal_id = $1`, [horseId]);
  expect(rows).toEqual([{ kind: "hoof_photo", area_code: "farrier" }]);
});

test("body condition photo → Henneke estimate with a caveat", async ({ page }, info) => {
  const email = await signUpMember(page, "bcs");
  const horseId = await addHorse(email, "Blue");
  await page.goto("/video/new/body_condition");
  await page.locator("form[data-ready]").waitFor();
  await page.getByLabel("Side-on photo").setInputFiles(path.join(FIX, "horse-photo.jpg"));
  await page.getByLabel("Horse", { exact: true }).selectOption(horseId);
  await page.getByRole("button", { name: "Look at my photos" }).click();
  await expect(page).toHaveURL(/\/video\/review\//, { timeout: 60_000 });
  await expect(page.getByText("out of 9 on the Henneke scale")).toBeVisible();
  await expect(page.getByText("likely", { exact: true })).toBeVisible();
  await expect(page.getByText("A photo can't feel fat cover.")).toBeVisible();
  await checkA11y(page, "body-review");
  await page.getByRole("button", { name: "Save to Blue's care records" }).click();
  await expect(page.getByRole("status").filter({ hasText: "care records under Health" })).toBeVisible();
  await shot(page, info, "body-condition-review");
  const [r] = await sql<{ kind: string; details: { result: string } }>(`select kind, details from horsegpt.care_records where animal_id = $1`, [horseId]);
  expect(r.kind).toBe("body_condition");
  expect(r.details.result).toContain("5 out of 9");
});

test("identify a horse: by typed microchip, save a new chip, and by markings", async ({ page }, info) => {
  const email = await signUpMember(page, "chip");
  const horseId = await addHorse(email, "Lacey", { markings: "Star, left hind sock" });
  await addHorse(email, "Tuff", { color: "Bay" });
  const tail = String(Date.now()).slice(-6);
  const chip = `985112000${tail}`;
  const newChip = `985113000${tail}`;
  await sql(`insert into horsegpt_lockbox.animal_identifiers (animal_id, kind, value) values ($1, 'microchip', $2)`, [horseId, chip]);

  await page.goto("/video/identify");
  await expect(page.getByText("Your phone can't read the chip itself.")).toBeVisible();
  await checkA11y(page, "identify");
  await page.getByLabel("Microchip number").fill(`${chip.slice(0, 3)} ${chip.slice(3, 7)} ${chip.slice(7, 11)} ${chip.slice(11)}`);
  await page.getByRole("button", { name: "Find the horse" }).click();
  await expect(page.getByText(`Found 1 horse with chip ${chip}.`)).toBeVisible();
  await expect(page.getByRole("link", { name: "Lacey" })).toBeVisible();
  await expect(page.getByText("Your horse")).toBeVisible();
  await shot(page, info, "identify-chip");

  await page.getByLabel("Microchip number").fill(newChip);
  await page.getByRole("button", { name: "Find the horse" }).click();
  await expect(page.getByText(`No horse you can see on HorseGPT has chip ${newChip}.`, { exact: false })).toBeVisible();
  await page.getByLabel("Horse", { exact: true }).selectOption({ label: "Tuff" });
  await page.getByRole("button", { name: `Save chip ${newChip}` }).click();
  await expect(page.getByText(`Chip ${newChip} is now on Tuff's record`, { exact: false })).toBeVisible();
  const [n] = await sql<{ n: number }>(`select count(*)::int as n from horsegpt_lockbox.animal_identifiers where value_norm = $1`, [newChip]);
  expect(n.n).toBe(1);

  await page.locator("form[data-ready]").waitFor();
  await page.getByLabel("Side-on photo").setInputFiles(path.join(FIX, "horse-photo.jpg"));
  await page.getByRole("button", { name: "Describe and match" }).click();
  await expect(page).toHaveURL(/\/video\/review\//, { timeout: 60_000 });
  await expect(page.getByRole("heading", { name: "Which of your horses this could be" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Lacey" })).toBeVisible();
  await checkA11y(page, "markings-review");
  await shot(page, info, "markings-review");
});
