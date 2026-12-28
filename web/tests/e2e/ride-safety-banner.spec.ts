import { expect, test } from "@playwright/test";
import { finishSetup, joinWithCode, setupInvite, signUpMember, sql, uniqueEmail } from "./helpers";
import { userId } from "./wave6-ride-helpers";

// Riding's Safety check-in: "I need help" sits right above "I'm back safe". If the "Add your cell number" strip came after
// the page, it would push the buttons down, and a finger aimed at "I'm back safe" would call for help instead.
// The app's service worker would hand over saved scripts and skip the hold below.
test.use({ serviceWorkers: "block" });
test.setTimeout(120_000);

test("a tap aimed at I'm back safe as the page opens never lands on I need help", async ({ page }) => {
  const watcherEmail = uniqueEmail("wren");
  const other = await page.context().browser()!.newContext();
  const watcherPage = await other.newPage();
  await joinWithCode(watcherPage, await setupInvite(watcherEmail), watcherEmail, "Wren", "Watcher");
  await finishSetup(watcherPage);
  await other.close();
  const rider = await userId(await signUpMember(page, "strip-safe"));
  const back = new Date(Date.now() + 2 * 3600_000).toISOString();
  const [checkin] = await sql<{ id: string }>(
    `insert into horsegpt_lockbox.safety_checkins (user_id, expected_back_at, watcher_ids) values ($1, $2, array[$3::uuid]) returning id`,
    [rider, back, await userId(watcherEmail)]);
  await page.context().addCookies([{ name: "hg_checkin", value: encodeURIComponent(`${checkin.id}|${back}`), url: page.url() }]);

  // The page as it first shows, before the app's own code has arrived: this is where the finger aims.
  let arrive = () => {};
  const arrived = new Promise<void>((done) => { arrive = done; });
  await page.route("**/_next/static/**/*.js", async (route) => { await arrived; await route.continue(); });
  await page.goto("/ride/safety", { waitUntil: "commit" });
  const safe = page.getByRole("button", { name: "I'm back safe" });
  await expect(safe).toBeVisible();
  const aim = (await safe.boundingBox())!;

  arrive();
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("region", { name: "Add your cell number" })).toBeVisible();
  await page.mouse.click(aim.x + aim.width / 2, aim.y + aim.height / 2);
  const status = async () => (await sql<{ status: string }>(`select status from horsegpt_lockbox.safety_checkins where id = $1`, [checkin.id]))[0].status;
  await expect.poll(status, { timeout: 15_000 }).not.toBe("active");
  expect(await status()).toBe("done");
});
