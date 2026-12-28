import { test, expect, type Page } from "@playwright/test";
import { checkA11y, sql } from "./helpers";
import { addByHand, addHorse, member, saveByHand, shot } from "./video-helpers";

// The parts of the video app that start off: AI notes, asking about a picture, and event clips.
// The AI here is the stand-in one from scripts/mock-services.mjs, never a real one.
const KEYS = ["video_ai_notes", "video_ask_frame", "video_event_clips"];
const turn = (on: boolean) => sql(`update horsegpt.feature_flags set enabled = $1 where key = any($2)`, [on, KEYS]);
test.use({ actionTimeout: 30_000 });
test.afterEach(() => turn(false));

/** The running site keeps a switch for a few seconds, so the page is opened again until the button shows. */
const openUntil = (page: Page, address: string, button: string) => expect(async () => {
  await page.goto(address);
  await expect(page.getByRole("button", { name: button }).first()).toBeVisible({ timeout: 1500 });
}).toPass({ timeout: 70_000 });
const noButtons = async (page: Page) => {
  await expect(page.getByRole("button", { name: "Get AI notes on this run" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Ask about this frame" })).toHaveCount(0);
};

test("AI notes and a question about a picture: hidden while off, answered and kept once on", async ({ browser }, info) => {
  test.setTimeout(240_000);
  const { page, id, close } = await member(browser, info, "vnotes");
  await addByHand(page, await addHorse(id, "Sample Comet"));
  const log = await saveByHand(page);
  await noButtons(page);
  const off = await page.request.post("/api/vision/run", { data: { log, task: "notes", pictures: [] } });
  expect(off.ok()).toBe(false);

  await turn(true);
  await openUntil(page, `/video/${log}`, "Get AI notes on this run");
  // The page and the AI's own address each keep the switch for a few seconds.
  await expect(async () => {
    await page.getByRole("button", { name: "Get AI notes on this run" }).click();
    await expect(page.getByText("Most of the time went in the second turn.").first()).toBeVisible({ timeout: 6000 });
  }).toPass({ timeout: 70_000 });
  await page.getByRole("button", { name: "Ask about this frame" }).click();
  await page.getByLabel(/^Your question about the picture at/).fill("Where should I be looking here?");
  await page.getByRole("button", { name: "Ask about this picture" }).click();
  await expect(page.getByText("Your eyes are on the barrel.", { exact: false }).first()).toBeVisible({ timeout: 30_000 });
  await checkA11y(page, "video-ai-notes");
  await shot(page, info, "17-ai-notes");
  const kinds = await sql<{ kind: string }>(`select n.kind from horsegpt.video_run_notes n join horsegpt.video_runs r on r.id = n.run_id where r.log_id = $1 order by n.kind`, [log]);
  expect(kinds.map((k) => k.kind)).toEqual(["frame", "notes"]);

  // Somebody else who can watch the run sees no AI buttons and none of the notes.
  const other = await member(browser, info, "vnotes2");
  await other.page.goto(`/video/${log}`);
  await expect(other.page.getByRole("heading", { name: "Sample Comet", exact: true })).toBeVisible();
  await noButtons(other.page);
  await expect(other.page.getByText("Most of the time went in the second turn.")).toHaveCount(0);
  await Promise.all([close(), other.close()]);
});

test("event clips: staff add an event's video and its draw, a rider claims a clip, staff answer", async ({ browser }, info) => {
  test.setTimeout(240_000);
  const event = `Sample Creek Jackpot ${info.project.name} ${Date.now()}`;
  const boss = await member(browser, info, "vclipstaff");
  const rider = await member(browser, info, "vcliprider");
  await addHorse(rider.id, "Sample Willow");
  await rider.page.goto("/video/clips");
  await expect(rider.page.getByRole("button", { name: "This is my run" })).toHaveCount(0);
  await shot(rider.page, info, "18-clips-off");
  await turn(true);
  await sql(`insert into horsegpt.admins (user_id, role) values ($1, 'owner') on conflict do nothing`, [boss.id]);
  try {
    const { page } = boss;
    await page.goto("/admin/video?tab=events");
    const fold = page.locator("details", { hasText: "Add an event video" }).last();
    if ((await fold.getAttribute("open")) === null) await fold.locator("summary").click();
    await fold.getByLabel("Event name").fill(event);
    await fold.getByLabel("Video address").fill("https://video.example.com/sample-creek");
    await fold.getByLabel("Turned on").check();
    await fold.getByLabel("Reason", { exact: true }).fill("Added in a test");
    await fold.getByRole("button", { name: "Add the event video" }).click();
    await expect(fold.getByText(/permission/i).last()).toBeVisible(); // it can't be on without the proof
    expect(await sql(`select 1 from horsegpt.video_event_sources where event_name = $1`, [event])).toHaveLength(0);
    await fold.getByLabel("Proof of the event's permission").fill("Made-up letter, kept in the test");
    await fold.getByRole("button", { name: "Add the event video" }).click();
    await expect.poll(async () => (await sql(`select 1 from horsegpt.video_event_sources where event_name = $1`, [event])).length).toBe(1);

    await page.goto("/admin/video?tab=clips");
    await page.getByLabel("Event video", { exact: true }).selectOption({ label: event });
    await page.getByLabel("Draw order").fill("1, Sample Willow, Casey Rider, 1:15\n2, Sample Juniper, Sample Someone, 2:40");
    await page.getByRole("button", { name: "Look it over" }).click();
    await expect(page.getByText("2 runs read.")).toBeVisible();
    await page.getByLabel("Reason", { exact: true }).fill("Cut in a test");
    await page.getByRole("button", { name: "Cut the clips" }).click();
    await expect(page.getByText("The clips are cut.", { exact: false })).toBeVisible();
    await shot(page, info, "19-admin-clips");

    // The names on the draw match the first clip, so it is theirs at once. The second waits for staff.
    await openUntil(rider.page, `/video/clips?q=${encodeURIComponent(event)}`, "This is my run");
    const claim = async (horse: string, says: string) => {
      const card = rider.page.locator("li", { hasText: event }).filter({ hasText: horse });
      await card.getByRole("button", { name: "This is my run" }).click();
      await rider.page.getByLabel("Horse", { exact: true }).selectOption({ label: "Sample Willow" });
      await rider.page.getByRole("button", { name: "Claim this run" }).click();
      await expect(card.getByText(says, { exact: false })).toBeVisible();
    };
    await claim("Sample Willow", "This clip is yours.");
    await claim("Sample Juniper", "Staff will check it");
    await checkA11y(rider.page, "video-clips");
    await shot(rider.page, info, "20-clips");

    await page.goto("/admin/video?tab=claims");
    const row = page.locator("li", { hasText: event });
    await row.getByLabel("Reason", { exact: true }).fill("The names do not match");
    await shot(page, info, "21-admin-claims");
    await row.getByRole("button", { name: "No", exact: true }).click();
    await expect.poll(async () => (await sql<{ s: string }>(`select c.claim_state s from horsegpt.video_clips c join horsegpt.video_event_sources e on e.id = c.source_id where e.event_name = $1 order by c.draw_no`, [event])).map((r) => r.s)).toEqual(["claimed", "open"]);
    const told = await sql<{ title: string }>(`select title from horsegpt.notifications where user_id = $1 and title like '%couldn%'`, [rider.id]);
    expect(told).toHaveLength(1);
  } finally {
    await sql(`delete from horsegpt.admins where user_id = $1`, [boss.id]);
    await sql(`update horsegpt.video_event_sources set enabled = false where event_name = $1`, [event]);
  }
  await Promise.all([boss.close(), rider.close()]);
});
