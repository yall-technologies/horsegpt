import { test, expect, type Browser, type Page } from "@playwright/test";
import path from "node:path";
import { joinWithCode, finishSetup, setupInvite, signUpMember, sql, uniqueEmail } from "./helpers";
import { addHorse, checkA11y, shot, userId } from "./wave6-ride-helpers";

// Riding extras: settings, straps and tags, challenges, coaching, lesson horses and the Admin list editor.

const LONG = 90_000;
test.describe.configure({ timeout: 240_000 });
test.use({ actionTimeout: 45_000, navigationTimeout: LONG });
const slow = expect.configure({ timeout: 45_000 });

/** A second signed-in person in their own browser window. */
async function otherMember(browser: Browser, first: string, last: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const email = uniqueEmail("extra");
  await joinWithCode(page, await setupInvite(email), email, first, last);
  await finishSetup(page);
  return { page, email, context };
}
const made = (tag: string) => `${tag}${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 6)}`;

/** A stand-in heart-rate strap: the real one needs a radio. It sends 0x00,88 and then the two-byte 0x01,150,0. */
async function fakeStrap(page: Page) {
  await page.addInitScript(() => {
    const value = Object.assign(new EventTarget(), {
      value: undefined as DataView | undefined,
      startNotifications: async () => {
        const send = (bytes: number[]) => { value.value = new DataView(new Uint8Array(bytes).buffer); value.dispatchEvent(new Event("characteristicvaluechanged")); };
        setTimeout(() => send([0, 88]), 200);
        setTimeout(() => send([1, 150, 0]), 1500);
      },
    });
    const device = Object.assign(new EventTarget(), {
      id: "strap-test-1", name: "Test strap",
      gatt: { connected: true, disconnect() {}, connect: async () => ({ getPrimaryService: async () => ({ getCharacteristic: async () => value }) }) },
    });
    Object.defineProperty(navigator, "bluetooth", { value: { requestDevice: async () => device }, configurable: true });
  });
}

test("riding settings: starting choices, then saved choices and a hidden zone, then cleared", async ({ page, context }, info) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 35.1234, longitude: -97.4321 });
  const email = await signUpMember(page, "extras");
  const me = await userId(email);
  await page.goto("/ride/settings");
  await slow(page.getByRole("heading", { name: "Riding settings" })).toBeVisible();
  await slow(page.getByText("You haven't picked, so you have HorseGPT's starting choice.")).toHaveCount(2);
  await expect(page.getByText("Other people never see the part of your line inside this circle.")).toBeVisible();
  await checkA11y(page, "settings");

  // Saving something else leaves the two starting choices following Admin.
  await page.getByLabel("Battery saver", { exact: false }).check();
  await page.getByRole("button", { name: "Save settings" }).click();
  await slow(page.getByRole("status").filter({ hasText: "riding settings are saved" })).toBeVisible();
  let [p] = await sql(`select * from horsegpt.ride_prefs where user_id = $1`, [me]);
  expect(p).toMatchObject({ battery_saver: true, visibility: null, rest_days: null });

  await page.getByLabel("Who sees new rides").selectOption("private");
  await page.getByLabel("Rest days a week that keep a streak").selectOption("3");
  await page.getByLabel("How often").selectOption({ label: "Every half mile" });
  await page.getByLabel("Zone", { exact: true }).selectOption("here");
  await page.getByRole("button", { name: "Find my position" }).click();
  await slow(page.getByText("Got your position.", { exact: false })).toBeVisible();
  await page.getByLabel("How far around it").selectOption("500");
  await page.getByRole("button", { name: "Save settings" }).click();
  await slow(page.getByText("A hidden zone is set", { exact: false })).toBeVisible();
  [p] = await sql(`select * from horsegpt.ride_prefs where user_id = $1`, [me]);
  expect(p).toMatchObject({ visibility: "private", rest_days: 3, spoken: true, spoken_every_m: 805, zone_m: 500, zone_lat: 35.1234, zone_lng: -97.4321 });
  await slow(page.getByLabel("Who sees new rides")).toHaveValue("private");
  await shot(page, info, "settings");

  await page.getByLabel("Zone", { exact: true }).selectOption("clear");
  await page.getByRole("button", { name: "Save settings" }).click();
  await slow(page.getByText("No hidden zone set.")).toBeVisible();
  [p] = await sql(`select * from horsegpt.ride_prefs where user_id = $1`, [me]);
  expect(p).toMatchObject({ zone_m: null, zone_lat: null, visibility: "private", rest_days: 3 });
});

test("straps and tags: no Bluetooth is said plainly; a tag is added, seen, moved and removed", async ({ page, context }, info) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 35.5, longitude: -97.5 });
  await page.addInitScript(() => Object.defineProperty(navigator, "bluetooth", { value: undefined, configurable: true }));
  const email = await signUpMember(page, "extras");
  await addHorse(email, "Biscuit");
  await page.goto("/ride/devices");
  await slow(page.getByText("This browser can’t connect to a heart-rate strap.")).toBeVisible();
  await expect(page.getByText("No tags yet.", { exact: false })).toBeVisible();
  await checkA11y(page, "devices-empty");

  await page.getByLabel("Label on the tag").fill("Blue halter tag");
  await page.locator("#tag-horse").selectOption({ label: "Biscuit" });
  await page.getByRole("button", { name: "Add tag" }).click();
  await slow(page.getByRole("heading", { name: "Blue halter tag" })).toBeVisible();
  await page.getByRole("button", { name: "I see it now" }).click();
  await slow(page.getByText("Seen just now, with your place.")).toBeVisible();
  const me = await userId(email);
  const [tag] = await sql<{ id: string; kind: string; last_lat: number; last_seen_at: Date; animal_id: string }>(`select * from horsegpt.ride_devices where user_id = $1`, [me]);
  expect(tag).toMatchObject({ kind: "tag", last_lat: 35.5 });
  expect(tag.animal_id).toBeTruthy();
  expect(tag.last_seen_at).toBeTruthy();
  await slow(page.getByRole("link", { name: "Open that place in maps" })).toBeVisible();
  await shot(page, info, "devices");

  await page.locator(`#horse-${tag.id}`).selectOption({ label: "No horse" });
  await page.getByRole("button", { name: "Save horse" }).click();
  await slow(page.getByText("Now on no horse.")).toBeVisible();
  expect((await sql(`select animal_id from horsegpt.ride_devices where id = $1`, [tag.id]))[0]).toMatchObject({ animal_id: null });
  await page.getByRole("button", { name: "Remove Blue halter tag" }).click();
  await page.getByRole("button", { name: /Tap again to remove/ }).click();
  await slow(page.getByText("No tags yet.", { exact: false })).toBeVisible();
  expect(await sql(`select 1 from horsegpt.ride_devices where user_id = $1`, [me])).toHaveLength(0);
});

test("straps and tags: pair a strap, read it live, name it and put it on a horse", async ({ page }) => {
  await fakeStrap(page);
  const email = await signUpMember(page, "extras");
  await addHorse(email, "Maple");
  await page.goto("/ride/devices");
  await page.getByRole("button", { name: "Connect a strap" }).click();
  await slow(page.getByText("88 beats a minute")).toBeVisible();
  await slow(page.getByText("150 beats a minute")).toBeVisible();
  await page.getByLabel("Name of the strap").fill("Grey chest strap");
  await page.locator("#strap-horse").selectOption({ label: "Maple" });
  await page.getByRole("button", { name: "Save strap" }).click();
  await slow(page.getByRole("heading", { name: "Grey chest strap" })).toBeVisible();
  await checkA11y(page, "devices-strap");
  const rows = await sql(`select kind, label, device_ref from horsegpt.ride_devices where user_id = $1`, [await userId(email)]);
  expect(rows).toEqual([{ kind: "strap", label: "Grey chest strap", device_ref: "strap-test-1" }]);
});

test("challenges: make, join, board with a tie, leave and remove", async ({ page, browser }, info) => {
  const email = await signUpMember(page, "extras");
  const me = await userId(email);
  const title = `${made("Trot")} month`;
  await page.goto("/ride/challenges");
  await slow(page.getByRole("heading", { name: "Challenges", exact: true })).toBeVisible();
  await checkA11y(page, "challenges");
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
  await page.getByLabel("Name", { exact: true }).fill(title);
  await page.getByLabel("What it counts").selectOption("rides");
  await page.getByLabel("Target (optional)").fill("1");
  await page.getByLabel("First day").fill(day(-3));
  await page.getByLabel("Last day").fill(day(20));
  await page.getByRole("button", { name: "Make challenge" }).click();
  await slow(page.getByText("Challenge made, and you're in it.")).toBeVisible();
  const [c] = await sql<{ id: string; measure: string; target: string; visibility: string }>(`select * from horsegpt.ride_challenges where user_id = $1`, [me]);
  expect(c).toMatchObject({ measure: "rides", visibility: "members" });
  expect(Number(c.target)).toBe(1);

  const friend = await otherMember(browser, "Robin", made("Vale"));
  await friend.page.goto("/ride/challenges");
  await friend.page.getByRole("button", { name: `Join ${title}` }).click();
  await slow(friend.page.getByRole("button", { name: `Leave ${title}` })).toBeVisible();
  const them = await userId(friend.email);
  expect(await sql(`select 1 from horsegpt.ride_challenge_people where challenge_id = $1`, [c.id])).toHaveLength(2);

  // One ride each (a tie); one of them impossibly fast.
  for (const [who, mps] of [[me, 4], [them, 40]] as const) {
    await sql(`insert into horsegpt.training_logs (rider_id, kind, on_date, minutes, max_speed_mps) values ($1, 'ride', $2, 30, $3)`, [who, day(-1), mps]);
  }
  await page.goto(`/ride/challenges/${c.id}`);
  const board = page.getByRole("list", { name: "Riders" });
  await slow(board.getByText("Place 1, tied")).toHaveCount(2);
  await expect(board.getByText("You", { exact: true })).toBeVisible();
  await expect(board.getByText(/Worth a check: one ride here went faster than \d+ mph/)).toHaveCount(1);
  await expect(board.getByText("1 ride, target reached")).toHaveCount(2);
  await checkA11y(page, "challenge-board");
  await shot(page, info, "challenge");

  await friend.page.goto(`/ride/challenges/${c.id}`);
  await friend.page.getByRole("button", { name: `Leave ${title}` }).click();
  await slow(friend.page.getByRole("button", { name: `Join ${title}` })).toBeVisible();
  expect(await sql(`select 1 from horsegpt.ride_challenge_people where challenge_id = $1`, [c.id])).toHaveLength(1);
  await friend.context.close();

  await page.getByRole("button", { name: `Remove ${title}` }).click();
  await page.getByRole("button", { name: /Tap again to remove/ }).click();
  await slow(page).toHaveURL(/\/ride\/challenges$/);
  expect(await sql(`select 1 from horsegpt.ride_challenges where id = $1`, [c.id])).toHaveLength(0);
});

test("coaching: share a video with a coach, comment both ways, remove, stop sharing; an unshared video is still listed", async ({ page, browser }, info) => {
  const email = await signUpMember(page, "extras");
  const last = made("Hollow");
  const coach = await otherMember(browser, "Dana", last);
  await page.goto("/coaching");
  await slow(page.getByRole("heading", { name: "Share a ride video" })).toBeVisible();
  await checkA11y(page, "coaching-empty");
  const video = path.join(__dirname, "..", "fixtures", "ride-2s.mp4");
  await page.getByLabel("Video of your ride").setInputFiles(video);
  await page.getByLabel("What was the ride?").fill("Circles practice");
  // The first load of a page can be slow: type again until the search has heard it.
  await expect(async () => {
    await page.getByLabel("Your coach", { exact: true }).fill("");
    await page.getByLabel("Your coach", { exact: true }).fill(last);
    await expect(page.getByRole("button", { name: /Dana H\./ })).toBeVisible({ timeout: 10_000 });
  }).toPass({ timeout: 90_000 });
  await page.getByRole("button", { name: /Dana H\./ }).click();
  await page.getByRole("button", { name: "Share with my coach" }).click();
  await slow(page).toHaveURL(/\/coaching\/[0-9a-f-]{36}\?shared=1$/);
  const logId = new URL(page.url()).pathname.split("/").pop()!;
  expect(await sql(`select 1 from horsegpt.video_shares where training_log_id = $1 and revoked_at is null`, [logId])).toHaveLength(1);

  await coach.page.goto("/coaching");
  await coach.page.getByRole("link", { name: /Circles practice/ }).click();
  await coach.page.getByLabel("Comment", { exact: true }).fill("Keep your eyes up");
  await coach.page.getByRole("button", { name: /Add comment at/ }).click();
  await slow(coach.page.getByText("Comment added.")).toBeVisible();

  await page.reload();
  await slow(page.getByText("Keep your eyes up")).toBeVisible();
  await checkA11y(page, "coaching-ride");
  await shot(page, info, "coaching-ride");
  await page.getByRole("button", { name: /Remove the comment at/ }).click();
  await page.getByRole("button", { name: /Tap again to remove/ }).click();
  await slow(page.getByText("No comments yet.", { exact: false })).toBeVisible();
  expect(await sql(`select 1 from horsegpt.video_comments where training_log_id = $1`, [logId])).toHaveLength(0);
  await page.getByRole("button", { name: "Stop sharing with Dana H." }).click();
  await slow(page.getByText("Only you. It isn’t shared with anyone now.")).toBeVisible();
  await coach.context.close();

  // Saved for the AI coach only: never shared, so it must still be findable.
  await page.goto("/coaching");
  await page.getByLabel("Video of your ride").setInputFiles(video);
  await page.getByLabel("What was the ride?").fill("Solo lope work");
  await page.getByRole("radio", { name: "The AI coach", exact: true }).check();
  await page.getByRole("button", { name: "Save my ride" }).click();
  await slow(page).toHaveURL(/\/coaching\/[0-9a-f-]{36}\?ai=1$/);
  await page.getByRole("link", { name: "Coaching", exact: true }).last().click();
  await slow(page.getByRole("heading", { name: "Your videos not shared with anyone" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Solo lope work/ })).toBeVisible();
  expect(await sql(`select 1 from horsegpt.training_logs l join auth.users u on u.id = l.rider_id where u.email = $1 and l.what = 'Solo lope work'`, [email])).toHaveLength(1);
});

test("lesson horses: add limits, log a lesson, and get back to riding", async ({ page }) => {
  const email = await signUpMember(page, "extras");
  const horse = await addHorse(email, "Clover");
  await page.goto("/lesson-horses");
  await page.getByRole("button", { name: "Add a lesson horse" }).click();
  await page.getByLabel("Horse", { exact: true }).selectOption(horse);
  await page.getByRole("button", { name: "Save limits" }).click();
  await slow(page.getByRole("heading", { name: "Clover" })).toBeVisible();
  await page.getByRole("button", { name: "Log a lesson" }).click();
  await page.getByRole("button", { name: "Log it" }).click();
  await slow(page.getByText("Lesson logged for Clover.")).toBeVisible();
  expect(await sql(`select 1 from horsegpt.horse_uses where animal_id = $1`, [horse])).toHaveLength(1);
  await page.getByRole("link", { name: "Back to riding" }).click();
  await slow(page).toHaveURL(/\/ride\/more$/);
});

test("Admin: change, add and check riding list entries; members can't open it", async ({ page }, info) => {
  const email = await signUpMember(page, "extras");
  await page.goto("/admin/riding-lists");
  await slow(page.getByRole("heading", { name: "Riding lists" })).toHaveCount(0);
  const me = await userId(email);
  const name = `${made("Sleet")} on the path`;
  await sql(`insert into horsegpt.admins (user_id) values ($1) on conflict do nothing`, [me]);
  try {
    await page.goto("/admin/riding-lists");
    await slow(page.getByRole("heading", { name: "Riding lists" })).toBeVisible();
    await checkA11y(page, "admin-lists");
    await page.getByLabel("List", { exact: true }).selectOption("trail_word");
    await page.getByRole("button", { name: "Show list" }).click();
    await slow(page.getByRole("heading", { name: "Trail report words" })).toBeVisible();
    const add = page.getByRole("region", { name: "Add an entry" });
    await slow(add.getByRole("button", { name: "Add entry" })).toBeEnabled(); // the form is ready
    await add.getByLabel("Name").fill(name);
    await add.getByLabel("This is a warning").check();
    await add.getByRole("button", { name: "Add entry" }).click();
    await slow(add.getByText(`${name} is added.`)).toBeVisible();
    const row = () => sql<{ key: string; detail: unknown; active: boolean }>(`select key, detail, active from horsegpt.ride_lists where user_id is null and list = 'trail_word' and label = $1`, [name]);
    expect(await row()).toMatchObject([{ detail: { warn: true }, active: true }]);

    const entry = page.locator("details", { hasText: name });
    await entry.locator("summary").click();
    await entry.getByLabel("On (members can see it)").uncheck();
    await entry.getByRole("button", { name: "Save changes" }).click();
    await slow(entry.getByText(`${name} is changed.`)).toBeVisible();
    expect((await row())[0].active).toBe(false);
    await expect(entry.getByLabel("On (members can see it)")).not.toBeChecked();
    const audit = await sql(`select 1 from horsegpt.audit_log where actor = $1 and action = 'ride_list.save'`, [me]);
    expect(audit).toHaveLength(2);
    await shot(page, info, "admin-lists");

    // The JSON box names the mistake and saves nothing.
    await page.getByLabel("List", { exact: true }).selectOption("drill");
    await page.getByRole("button", { name: "Show list" }).click();
    await slow(page.getByRole("heading", { name: "Drills" })).toBeVisible();
    await slow(add.getByRole("button", { name: "Add entry" })).toBeEnabled(); // the form is ready
    await add.getByLabel("Name").fill(`${name} drill`);
    await add.getByLabel("Details (JSON)").fill('{"mach": "circle"}');
    await add.getByRole("button", { name: "Add entry" }).click();
    await slow(add.getByText('"mach" isn\'t a field', { exact: false })).toBeVisible();
    await expect(add.getByLabel("Details (JSON)")).toHaveValue('{"mach": "circle"}');
    expect(await sql(`select 1 from horsegpt.ride_lists where label = $1`, [`${name} drill`])).toHaveLength(0);
  } finally {
    await sql(`delete from horsegpt.ride_lists where user_id is null and label like $1`, [`${name}%`]);
    await sql(`delete from horsegpt.admins where user_id = $1`, [me]);
  }
});
