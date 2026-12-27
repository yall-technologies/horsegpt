import { expect, test } from "@playwright/test";
import { checkA11y, pageAlert, sql } from "./helpers";
import { farmFor, fits, landMember, longKeyFits, open, removeTwice, shot, unfold } from "./land-helpers";

// RanchWatch from an empty start: add a tank, a gate and a camera, read them, clear alerts, share them with a farm, and let a gadget send readings.
test.setTimeout(240_000);

test("a tank warns when it is low, a gate when it is open, and all of it can be taken away", async ({ browser }) => {
  const { page } = await landMember(browser, "ranch");
  await open(page, "/ranch/watch");
  await expect(page.getByRole("heading", { name: "Nothing to watch yet" })).toBeVisible();
  await expect(page.getByText("Nothing needs a look right now.")).toBeVisible();
  await shot(page, "ranch-empty");
  await page.getByRole("link", { name: "Add your first one" }).click();
  await expect(page.getByRole("heading", { name: "What do you want to watch?" })).toBeVisible();
  await checkA11y(page, "ranch-kinds");
  await page.getByRole("link", { name: "Water tank or trough" }).click();
  await expect(page.getByRole("heading", { name: "Water tank or trough" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Name").fill("Sample North Tank");
  await page.getByLabel("How much it holds").fill("1,000");
  await page.getByLabel("Tell me at or over").fill("100");
  await page.getByLabel("Tell me at or under").fill("200");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(pageAlert(page)).toContainText("The low level has to be under the high one.");
  await page.getByLabel("Tell me at or over").fill("");
  await page.getByLabel("Tell me at or under").fill("");
  await page.getByLabel("Who fills or fixes it").fill("Sample Water Hauling");
  await page.getByLabel("Their phone").fill("555-0100");
  let form = await unfold(page, "Where it is");
  await form.getByRole("application", { name: "Map to pick where it is" }).locator("canvas").click({ position: { x: 120, y: 100 } });
  await expect(form.getByText("The place is picked.")).toBeVisible();
  await checkA11y(page, "ranch-new");
  await fits(page);
  await shot(page, "ranch-new");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Sample North Tank", level: 1 })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("No reading yet")).toBeVisible();
  await expect(page.getByText("250 gallons")).toBeVisible();
  await expect(page.getByRole("region", { name: "Map of Sample North Tank" })).toBeVisible();
  await expect(page.getByText("Let a gadget send its readings")).toHaveCount(0);
  await page.waitForLoadState("networkidle");

  // A low reading opens one alert; a good one closes it.
  form = await unfold(page, "Add a reading");
  await form.getByLabel("What it reads now, in gallons").fill("half");
  await form.getByRole("button", { name: "Save reading" }).click();
  await expect(pageAlert(page)).toContainText("Type the reading as a number.");
  await form.getByLabel("What it reads now, in gallons").fill("200");
  await form.getByLabel("Note").fill("Float is stuck");
  await form.getByRole("button", { name: "Save reading" }).click();
  await expect(page.getByText("Sample North Tank is low: 200 gallons")).toBeVisible();
  await expect(page.getByText("200 gallons, 20% full")).toBeVisible();
  await checkA11y(page, "ranch-tank");
  await fits(page);
  await shot(page, "ranch-tank");
  await page.locator("summary", { hasText: "Add a reading" }).click();
  form = await unfold(page, "Add a reading");
  await form.getByLabel("What it reads now, in gallons").fill("900");
  await form.getByRole("button", { name: "Save reading" }).click();
  await expect(page.getByText("900 gallons, 90% full")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Needs a look" })).toHaveCount(0);
  form = await unfold(page, "Handled before (1)");
  await expect(form.getByText("A new reading is back to normal.")).toBeVisible();

  // The reading was a mistake: taking it away puts the old one back.
  await removeTwice(page, "Remove", "Tap again to remove", page.getByRole("listitem").filter({ hasText: "900 gallons" }));
  await expect(page.getByText("200 gallons, 20% full")).toBeVisible();

  // A gate that should be shut.
  await open(page, "/ranch/watch/new?kind=gate");
  await page.getByLabel("Name").fill("Sample Road Gate");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Sample Road Gate", level: 1 })).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState("networkidle");
  form = await unfold(page, "Add a reading");
  await form.getByLabel("How it is now").selectOption("open");
  await form.getByRole("button", { name: "Save reading" }).click();
  await expect(page.getByText("Sample Road Gate is open")).toBeVisible();

  // The home screen has one list; a note typed by hand goes on it too.
  await open(page, "/ranch/watch");
  await expect(page.getByRole("region", { name: "Map of what you watch" })).toBeVisible();
  form = await unfold(page, "Add something to check");
  await form.getByLabel("What needs a look").fill("Sample fence down by the creek");
  await form.getByRole("button", { name: "Put it on the list" }).click();
  const down = page.getByRole("listitem").filter({ hasText: "Sample fence down by the creek" });
  await expect(down).toBeVisible();
  await checkA11y(page, "ranch-home");
  await fits(page);
  await shot(page, "ranch-home");
  form = await unfold(page, "Mark it handled", down);
  await form.getByLabel("What was done").fill("Two new posts");
  await form.getByRole("button", { name: "It's handled" }).click();
  form = await unfold(page, "Handled lately");
  await expect(form.getByText("Two new posts")).toBeVisible();

  // Changed, put away, brought back into view, deleted.
  await page.getByRole("listitem").getByRole("link", { name: "Sample Road Gate" }).click();
  await expect(page.getByRole("heading", { name: "Sample Road Gate", level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");
  form = await unfold(page, "Change it");
  await form.getByLabel("Not watched any more").check();
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("main").getByText("Not watched any more").first()).toBeVisible();
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByText("Add a reading")).toHaveCount(0);
  await unfold(page, "Change it");
  await removeTwice(page, "Delete it and all its readings", "Tap again to delete it all");
  await expect(page).toHaveURL(/\/ranch\/watch$/);
  await expect(page.getByText("Sample Road Gate")).toHaveCount(0);
});

test("a farm's helper sees the tank, writes a reading and takes the alert, but can't change the tank", async ({ browser }) => {
  const owner = await landMember(browser, "ranchowner"), helper = await landMember(browser, "ranchhelp"), stranger = await landMember(browser, "ranchother");
  const farm = await farmFor(owner.id, helper.id, { edit: false, money: false });
  const [{ id }] = await sql<{ id: string }>("insert into horsegpt.ranchwatch_devices (owner_id, farm_id, name, unit, low_at) values ($1, $2, 'Sample Shared Tank', 'gallons', 50) returning id", [owner.id, farm]);
  await open(stranger.page, `/ranch/watch/${id}`);
  await expect(stranger.page.getByText("Sample Shared Tank")).toHaveCount(0);
  await open(helper.page, `/ranch/watch/${id}`);
  await expect(helper.page.getByText("the person who runs the farm sets it up")).toBeVisible();
  await expect(helper.page.locator("summary", { hasText: "Change it" })).toHaveCount(0);
  let form = await unfold(helper.page, "Add a reading");
  await form.getByLabel("What it reads now, in gallons").fill("10");
  await form.getByRole("button", { name: "Save reading" }).click();
  await expect(helper.page.getByText("Sample Shared Tank is low: 10 gallons")).toBeVisible();
  await helper.page.getByRole("button", { name: "I'll look at it" }).click();
  await expect(helper.page.getByText("Looking at it: You")).toBeVisible();
  await open(owner.page, "/ranch/watch");
  const alert = owner.page.getByRole("listitem").filter({ hasText: "Sample Shared Tank is low" });
  await expect(alert).toContainText("Looking at it:");
  await expect(alert).not.toContainText("Someone on the farm");
  form = await unfold(owner.page, "Ask someone to look", alert);
  await form.getByRole("button", { name: "Ask them" }).click();
  await expect(alert).toContainText("They get a notice");
  await fits(owner.page);
  await shot(owner.page, "ranch-shared");
});

test("a gadget sends readings with its key only while the switch is on, and the app can be switched off", async ({ browser, request }) => {
  const { page, id: me } = await landMember(browser, "gadget");
  const [{ id }] = await sql<{ id: string }>("insert into horsegpt.ranchwatch_devices (owner_id, name, unit) values ($1, 'Sample Gadget Tank', 'gallons') returning id", [me]);
  const flag = (key: string, on: boolean) => sql("update horsegpt.feature_flags set enabled = $2 where key = $1", [key, on]);
  const post = (key: string, data: unknown) => request.post("/api/ranch/reading", { headers: { authorization: `Bearer ${key}` }, data });
  try {
    await flag("ranch_gadget_posts", true);
    await expect(async () => { await open(page, `/ranch/watch/${id}`); await expect(page.getByText("Let a gadget send its readings")).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 60_000 });
    const form = await unfold(page, "Let a gadget send its readings");
    await form.getByRole("button", { name: "Make a key" }).click();
    const said = await form.getByText(/Copy this key now/).innerText(), key = /ranch_[A-Za-z0-9_-]{43}/.exec(said)?.[0] ?? "";
    await fits(page);
    await longKeyFits(page, form.getByText(/Copy this key now/));
    expect((await post("ranch_" + "x".repeat(43), { value: 5 })).status()).toBe(401);
    expect((await request.post("/api/ranch/reading", { data: { value: 5 } })).status()).toBe(401);
    expect((await post(key, { value: "5" })).status()).toBe(400);
    expect((await post(key, { value: 640 })).status()).toBe(200);
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByText("Sent by the gadget")).toBeVisible();
    await unfold(page, "Let a gadget send its readings");
    await removeTwice(page, "Turn the key off", "Tap again to turn it off");
    await expect(page.getByText("It has a key, made")).toHaveCount(0);
    expect((await post(key, { value: 5 })).status()).toBe(401);
    await flag("ranch_gadget_posts", false);
    expect((await post(key, { value: 5 })).status()).toBe(503);
    await flag("app_ranchwatch", false);
    await expect(async () => { await open(page, "/ranch/watch"); await expect(page.getByText("RanchWatch is off right now")).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 60_000 });
  } finally { await flag("ranch_gadget_posts", false); await flag("app_ranchwatch", true); }
});
