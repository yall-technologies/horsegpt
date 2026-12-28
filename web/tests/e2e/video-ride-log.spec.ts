import { test, expect, type Browser, type Page } from "@playwright/test";
import { checkA11y, sql } from "./helpers";
import { addByHand, addHorse, expectNoRun, member, moreRun, saveByHand, shot } from "./video-helpers";

// A filmed run where it meets the ride log and the saved runs: it is changed and shared on its own page only, for its rider,
// the horse's team and other members, and its rider can still delete it from the ride log.
test.use({ actionTimeout: 30_000 });

const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
/** The run's own card is there, and nothing that would change or share the run a second way. */
async function expectFilmed(page: Page, log: string) {
  await page.goto(`/ride/${log}`);
  await expect(heading(page, "This is a filmed run")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open the run", exact: true })).toHaveAttribute("href", `/video/${log}`);
  await expect(page.getByText("Change this session")).toHaveCount(0);
  await expect(page.getByText("Who can see it", { exact: true })).toHaveCount(0);
  for (const name of ["Kudos and comments", "Compare"]) await expect(heading(page, name)).toHaveCount(0);
}
const notThere = async (page: Page, address: string) => { await page.goto(address); await expect(heading(page, "Page not found")).toBeVisible(); };
async function joinTeam(browser: Browser, info: Parameters<typeof member>[1], horse: string, tag: string) {
  const mate = await member(browser, info, tag);
  await sql(`insert into horsegpt.horse_shares (animal_id, user_id, role, granted_by) select id, $2, 'trainer', owner_id from horsegpt.animals where id = $1`, [horse, mate.id]);
  return mate;
}

test("a filmed run in the ride log opens on its own page, for its rider, the horse's team and other members", async ({ browser }, info) => {
  test.setTimeout(300_000);
  const rider = await member(browser, info, "vlogrider");
  const { page } = rider;
  const horse = await addHorse(rider.id, "Sample Comet");
  await addByHand(page, horse);
  const log = await saveByHand(page);

  // Its rider: the card and Delete, and the way to the run works.
  await expectFilmed(page, log);
  await expect(page.getByRole("button", { name: "Delete session" })).toBeVisible();
  await checkA11y(page, "ride-filmed-run");
  await shot(page, info, "20-ride-log-rider");
  await page.getByRole("link", { name: "Open the run", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/video/${log}$`));
  await expect(heading(page, "Sample Comet")).toBeVisible();

  // A plain ride keeps its own form.
  const [plain] = await sql<{ id: string }>(
    `insert into horsegpt.training_logs (kind, animal_id, rider_id, minutes) values ('ride', $1, $2, 30) returning id`, [horse, rider.id]);
  await page.goto(`/ride/${plain.id}`);
  await expect(page.getByText("Change this session")).toBeVisible();
  await expect(heading(page, "This is a filmed run")).toHaveCount(0);

  // The saved runs in Tools send it to its video, and so does the old edit address.
  await page.goto("/tools/runs");
  const row = page.getByTestId("run-list").getByRole("listitem");
  await expect(row).toHaveCount(1);
  await expect(row.getByRole("link", { name: /^Open the video of/ })).toHaveAttribute("href", `/video/${log}`);
  await expect(row.getByRole("link", { name: /^Edit/ })).toHaveCount(0);
  await shot(page, info, "21-saved-runs");
  await page.goto(`/tools/runs/${log}`);
  await expect(page).toHaveURL(new RegExp(`/video/${log}$`));

  // Somebody on the horse's team sees the same card and can't delete it.
  const mate = await joinTeam(browser, info, horse, "vlogmate");
  await expectFilmed(mate.page, log);
  await expect(mate.page.getByRole("button", { name: "Delete session" })).toHaveCount(0);
  await checkA11y(mate.page, "ride-filmed-run-team");
  await shot(mate.page, info, "22-ride-log-team");

  // Another member gets the short card once the ride line is shared, and only while the run is.
  const other = await member(browser, info, "vlogother");
  await notThere(other.page, `/ride/${log}`);
  await sql(`update horsegpt.training_logs set visibility = 'members' where id = $1`, [log]);
  await expectFilmed(other.page, log);
  await expect(other.page.getByRole("button", { name: "Delete session" })).toHaveCount(0);
  await shot(other.page, info, "23-ride-log-other");
  await page.getByLabel("Who sees this run", { exact: true }).selectOption({ label: "Only me" });
  await page.getByRole("button", { name: "Save who sees it" }).click();
  await expect(page.getByText("This run is now set to Only me.")).toBeVisible();
  for (const who of [mate, other]) {
    await notThere(who.page, `/ride/${log}`);
    await expectNoRun(who.page, log);
  }
  for (const who of [rider, mate, other]) await who.close();
});

test("its rider deletes a filmed run from the ride log with a second tap, and only that one goes", async ({ browser }, info) => {
  test.setTimeout(240_000);
  const rider = await member(browser, info, "vlogdelete");
  const { page } = rider;
  await addByHand(page, await addHorse(rider.id, "Sample Comet"));
  const log = await saveByHand(page);
  const kept = await moreRun(rider.id, log, {});
  const left = async () => (await sql<{ id: string }>(
    `select r.log_id id from horsegpt.video_runs r join horsegpt.training_logs t on t.id = r.log_id where t.rider_id = $1`, [rider.id])).map((r) => r.id).sort();

  await page.goto(`/ride/${log}`);
  await page.getByRole("button", { name: "Delete session" }).click();
  await expect(page.getByRole("button", { name: "Tap again to delete" })).toBeVisible();
  expect(await left()).toEqual([log, kept].sort()); // one tap deletes nothing
  await page.getByRole("button", { name: "Tap again to delete" }).click();
  await expect(page).toHaveURL(/\/ride\?deleted=1$/);
  expect(await left()).toEqual([kept]);
  await notThere(page, `/ride/${log}`);
  await expectNoRun(page, log);
  await page.goto(`/video/${kept}`);
  await expect(heading(page, "Sample Comet")).toBeVisible();
  await rider.close();
});
