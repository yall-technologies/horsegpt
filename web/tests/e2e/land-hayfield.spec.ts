import { expect, test } from "@playwright/test";
import { checkA11y, pageAlert, sql } from "./helpers";
import { dayFrom, farmFor, fits, landMember, open, removeTwice, shot, unfold } from "./land-helpers";

// HayField from an empty start: draw a field, work it, graze it, make hay, run water, and share it with a farm's helper.
test.setTimeout(240_000);
const SQUARE = { corners: [[-97.8, 32.75], [-97.796, 32.75], [-97.796, 32.754], [-97.8, 32.754]] };

test("a field is drawn, sprayed, grazed and rested, and the job shows in Today and Money", async ({ browser }) => {
  const { page, id: me } = await landMember(browser, "hay");
  await open(page, "/hay");
  await expect(page.getByRole("heading", { name: "No fields yet" })).toBeVisible();
  await shot(page, "hay-empty");
  await page.getByRole("link", { name: "Add your first field" }).click();
  await expect(page.getByRole("heading", { name: "Add a field" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Name").fill("Sample North");
  await page.getByLabel("Acres").fill("lots");
  await page.getByRole("button", { name: "Save field" }).click();
  await expect(pageAlert(page)).toContainText("Type the acres as a number");
  await page.getByLabel("Acres").fill("");

  // Tap four corners on the map: it measures as they go in, and taking one back works.
  const map = page.getByRole("application", { name: "Map to draw the field on" }).locator("canvas");
  await expect(map).toBeVisible({ timeout: 30_000 });
  const box = (await map.boundingBox())!;
  for (const [x, y] of [[0.3, 0.3], [0.6, 0.3], [0.6, 0.6], [0.3, 0.6], [0.1, 0.5]]) await map.click({ position: { x: box.width * x!, y: box.height * y! } });
  await expect(page.getByText(/acres, .* feet around\./)).toBeVisible();
  await page.getByRole("button", { name: "Take back last corner" }).click();
  expect(JSON.parse(await page.locator("input[name=map_json]").inputValue()).corners).toHaveLength(4);
  await checkA11y(page, "hay-new");
  await shot(page, "hay-new");
  // A country-wide map makes a huge shape, so the real corners go in the way the map posts them.
  await page.locator("input[name=map_json]").evaluate((el, v) => { (el as HTMLInputElement).value = v; }, JSON.stringify(SQUARE));
  await page.getByRole("button", { name: "Save field" }).click();
  await expect(page.getByRole("heading", { name: "Sample North", level: 1 })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Hay and pasture · 4\d(\.\d)? acres/)).toBeVisible();

  // Spray today with a keep-off day and a cost.
  let form = await unfold(page, "Add a job");
  await form.getByLabel("Job").selectOption("spray");
  await form.getByLabel("Product used").fill("Sample Weed Mix");
  await form.getByLabel("Label or EPA number").fill("000-111");
  await form.getByLabel("Keep animals off until").fill(dayFrom(-3));
  await form.getByLabel("Cost in dollars").fill("212.50");
  await form.getByRole("button", { name: "Save job" }).click();
  await expect(pageAlert(page)).toContainText("can't be before the job");
  await form.getByLabel("Keep animals off until").fill(dayFrom(7));
  await form.getByRole("button", { name: "Save job" }).click();
  await expect(page.getByText("The job is written down, and the cost is in Money.")).toBeVisible();
  await expect(page.getByText(/^Keep animals off until/).first()).toBeVisible();
  const [cost] = await sql<{ amount_cents: string; notes: string }>("select amount_cents, notes from horsegpt.expenses where created_by = $1", [me]);
  expect(Number(cost!.amount_cents)).toBe(21250);
  expect(cost!.notes).toBe("Spray, Sample North");

  // The same box, closed and opened, is ready for the next job. A planned one shows in Today and the calendar.
  await page.locator("summary", { hasText: "Add a job" }).click();
  form = await unfold(page, "Add a job");
  await form.getByLabel("Job").selectOption("fertilize");
  await form.getByLabel("Is it done or planned?").selectOption("planned");
  await form.getByLabel("Title").fill("Sample spring feed");
  await form.getByLabel("Day", { exact: true }).fill(dayFrom(0));
  await form.getByRole("button", { name: "Save job" }).click();
  await expect(page.getByText("The job is planned. It shows in Today and on the calendar.")).toBeVisible();
  // Today lists what's due next to a member's horses.
  await sql("insert into horsegpt.animals (owner_id, name) values ($1, 'Sample Pony')", [me]);
  await open(page, "/today");
  await expect(page.locator("main").getByText("Sample spring feed").first()).toBeVisible();

  // Animals on and off. The keep-off warning stays while the label says so.
  await open(page, "/hay");
  await page.getByRole("listitem").filter({ hasText: "Sample North" }).getByRole("link", { name: "Sample North" }).first().click();
  await expect(page.getByRole("heading", { name: "Sample North", level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page.getByText(/A product label says keep animals off until/)).toBeVisible();
  form = await unfold(page, "Put animals on");
  await form.getByLabel("How many").fill("6");
  await form.getByLabel("Group name").fill("Sample mares");
  await form.getByLabel("Day they went in").fill(dayFrom(-10));
  await form.getByLabel("Grass height in inches").fill("8");
  await form.getByRole("button", { name: "Put them on" }).click();
  await expect(page.getByText("They're on the field.")).toBeVisible();
  await expect(page.getByText("6 Sample mares")).toBeVisible();
  await expect(page.getByText(/About \d+ days of grass when they went in, \d+ left/)).toBeVisible();
  await expect(page.getByText("Animals on it")).toBeVisible();
  form = await unfold(page, "Take them off");
  await form.getByLabel("Day they came off").fill(dayFrom(-20));
  await form.getByRole("button", { name: "They're off" }).click();
  await expect(pageAlert(page).filter({ hasText: "It can't be before they went in" })).toBeVisible();
  await form.getByLabel("Day they came off").fill(dayFrom(0));
  await form.getByRole("button", { name: "They're off" }).click();
  await expect(page.getByText(/^Resting until/)).toBeVisible();

  // Mark the planned job done, then take it away.
  const job = page.getByRole("listitem").filter({ hasText: "Sample spring feed" });
  form = await unfold(page, "Mark done", job);
  await form.getByRole("button", { name: "Done", exact: true }).click();
  await expect(job.getByText(/^Done /)).toBeVisible();
  await checkA11y(page, "hay-field");
  await fits(page);
  await shot(page, "hay-field");
  await removeTwice(page, "Remove", "Tap again to remove", job);
  await expect(job).toHaveCount(0);
  const open2 = await sql("select 1 from horsegpt.calendar_events where created_by = $1 and source_table = 'hayfield_jobs' and status = 'open'", [me]);
  expect(open2).toHaveLength(0);

  await open(page, "/hay");
  await expect(page.getByRole("region", { name: "Map of your fields" })).toBeVisible();
  await checkA11y(page, "hay-home");
  await fits(page);
  await shot(page, "hay-home");

  // Change it, then delete it all.
  await page.getByRole("link", { name: "Sample North" }).first().click();
  await expect(page.getByRole("heading", { name: "Sample North", level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");
  form = await unfold(page, "Change this field");
  await form.getByLabel("Name").fill("Sample North Forty");
  await form.getByLabel("Days to rest after grazing").fill("40");
  await form.getByRole("button", { name: "Save field" }).click();
  await expect(page.getByRole("heading", { name: "Sample North Forty", level: 1 })).toBeVisible();
  await expect(page.getByText("The field is saved.")).toBeVisible();
  await removeTwice(page, "Delete this field, its jobs and its grazing", "Tap again to delete it all");
  await expect(page.getByRole("heading", { name: "No fields yet" })).toBeVisible({ timeout: 30_000 });
});

test("hay is counted, tested, warned about and used up; water turns run on and readings are kept", async ({ browser }) => {
  const { page, id: me } = await landMember(browser, "haystock");
  await sql("insert into horsegpt.hayfield_fields (owner_id, name, acres, lat, lng, map_json) values ($1, 'Sample East', 12, 32.752, -97.798, $2)", [me, JSON.stringify(SQUARE)]);
  await open(page, "/hay/stock");
  let form = await unfold(page, "Add hay");
  await form.getByLabel("Name").fill("Sample first cutting");
  await form.getByLabel("Field", { exact: true }).selectOption({ label: "Sample East" });
  await form.getByLabel("Bales").fill("200");
  await form.getByLabel("Pounds a bale").fill("sixty");
  await form.getByRole("button", { name: "Save hay" }).click();
  await expect(pageAlert(page)).toContainText("Type the bale weight as a number");
  await form.getByLabel("Pounds a bale").fill("60");
  await form.getByLabel("Moisture % when baled").fill("26");
  await form.getByLabel("Protein %").fill("11.5");
  await form.getByRole("button", { name: "Save hay" }).click();
  const lot = page.getByRole("listitem").filter({ hasText: "Sample first cutting" });
  await expect(lot).toContainText("6 tons");
  await expect(lot.getByText("Baled at 26% moisture.")).toBeVisible();
  await expect(lot).toContainText("Protein 11.5%");
  await expect(page.getByText("6 tons on hand")).toBeVisible();
  await page.getByLabel("Head to feed").fill("5");
  await page.getByRole("button", { name: "Work out the days" }).click();
  await expect(page.getByText(/That feeds 5 for about 109 days/)).toBeVisible();
  await page.waitForLoadState("networkidle");
  await checkA11y(page, "hay-stock");
  await fits(page);
  await shot(page, "hay-stock");
  await lot.getByRole("button", { name: "Put it in Feed and supplies" }).click();
  await expect(lot.getByRole("link", { name: "Counted down in Feed and supplies" })).toBeVisible();
  const [item] = await sql<{ on_hand: string }>("select i.on_hand from horsegpt.inventory_items i join horsegpt.hayfield_lots l on l.inventory_item_id = i.id where l.owner_id = $1", [me]);
  expect(Number(item!.on_hand)).toBe(200);
  form = await unfold(page, "It's all gone", lot);
  await form.getByLabel("What happened to it").selectOption("sold");
  await form.getByRole("button", { name: "Take it off the total" }).click();
  await expect(lot.getByText(/^Sold /)).toBeVisible();
  await expect(page.getByText("tons on hand")).toHaveCount(0);

  await open(page, "/hay/water");
  form = await unfold(page, "Add water");
  await form.getByLabel("Name").fill("Sample ditch");
  await form.getByLabel("Kind").selectOption("ditch");
  await form.getByLabel("Next turn").fill(dayFrom(0));
  await form.getByLabel("Days between turns").fill("10");
  await form.getByLabel("Hours a turn").fill("6");
  await form.getByLabel("Meter reads in").fill("gallons");
  await form.getByRole("button", { name: "Save water" }).click();
  const water = page.getByRole("listitem").filter({ hasText: "Sample ditch" });
  await expect(water.getByText("Next turn: Today")).toBeVisible();
  form = await unfold(page, "A turn was run", water);
  await form.getByRole("button", { name: "Save turn" }).click();
  await expect(water.getByText("Next turn: In 10 days")).toBeVisible();
  form = await unfold(page, "Add a meter reading", water);
  await form.getByLabel("Reading in gallons").fill("12,500");
  await form.getByRole("button", { name: "Save reading" }).click();
  form = await unfold(page, "Log (2)", water);
  await expect(form).toContainText("12,500 gallons");
  await expect(form).toContainText("6 hours");
  await checkA11y(page, "hay-water");
  await fits(page);
  await shot(page, "hay-water");

  await open(page, "/hay/weather");
  await expect(page.getByText("The next days at Sample East.")).toBeVisible();
  await expect(page.getByText("Wind looks right to spray").first()).toBeVisible();
  await checkA11y(page, "hay-weather");
  await fits(page);
  await shot(page, "hay-weather");
});

test("a farm's helper sees the fields and not the money, and a stranger sees nothing", async ({ browser }) => {
  const owner = await landMember(browser, "hayowner"), hand = await landMember(browser, "hayhand"), other = await landMember(browser, "hayother");
  await farmFor(owner.id, hand.id, { edit: false, money: false });
  await open(owner.page, "/hay/fields/new");
  await owner.page.getByLabel("Name").fill("Sample Shared");
  await owner.page.getByLabel("Acres").fill("20");
  await owner.page.getByLabel("Who can see it").selectOption({ label: "People at Sample Creek Farm" });
  await owner.page.getByRole("button", { name: "Save field" }).click();
  await expect(owner.page.getByRole("heading", { name: "Sample Shared", level: 1 })).toBeVisible({ timeout: 30_000 });
  const path = new URL(owner.page.url()).pathname;
  await open(hand.page, path);
  await expect(hand.page.getByRole("heading", { name: "Sample Shared", level: 1 })).toBeVisible();
  await expect(hand.page.getByText("You can look at this field but not change it.")).toBeVisible();
  await expect(hand.page.getByText("Add a job")).toHaveCount(0);
  // Told they may change it, they can.
  await sql("update horsegpt.barn_members set can_edit = true where user_id = $1", [hand.id]);
  await open(hand.page, path);
  const form = await unfold(hand.page, "Add a job");
  await form.getByLabel("Cost in dollars").fill("50");
  await form.getByRole("button", { name: "Save job" }).click();
  await expect(hand.page.getByText("The cost was not saved: only people who handle this farm's money can add one.")).toBeVisible();
  await open(other.page, path);
  await expect(other.page.getByRole("heading", { name: "Sample Shared" })).toHaveCount(0);
});

test("HayField can be switched off, and the words say so", async ({ browser }) => {
  const { page } = await landMember(browser, "hayoff");
  const flag = (on: boolean) => sql("update horsegpt.feature_flags set enabled = $1 where key = 'app_hayfield'", [on]);
  try {
    await flag(false);
    await expect(async () => { await open(page, "/hay"); await expect(page.getByRole("heading", { name: "HayField is off right now" })).toBeVisible({ timeout: 2_000 }); }).toPass({ timeout: 90_000 });
  } finally { await flag(true); }
});
