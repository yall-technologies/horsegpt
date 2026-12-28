// One person with two ranches: each older barn screen shows one ranch's horses, stock, tack and checklists at a time, whether
// the ranch comes from the address or from the picker, and a horse can still be brought over from the other ranch.
import type { Page } from "@playwright/test";
import { checkA11y, expect, fitsScreen, sql, test } from "./kit";

test.describe.configure({ mode: "serial" });
test.use({ file: "two-ranches" });

type Ranch = { barn: string; name: string; horse: string; hay: string; saddle: string; round: string };
let south: Ranch, north: Ranch;
const picker = (page: Page) => page.getByRole("combobox", { name: /^Barn/ });

/** One ranch with its own horse and feed, hay, saddle and round. */
async function fill(barn: string, name: string, owner: string, horse: string): Promise<Ranch> {
  const own = { hay: `${horse} hay`, saddle: `${horse} saddle`, round: `${horse} rounds` };
  await sql("insert into horsegpt.animals (owner_id, name, barn_name, farm_id, sex, visibility) values ($1, $2, $3, $4, 'mare', 'private')", [owner, `SAMPLE ${horse.toUpperCase()}`, horse, barn]);
  await sql("with p as (insert into horsegpt.feed_plans (animal_id, created_by, feeding_time) select id, $2, 'morning' from horsegpt.animals where farm_id = $1 and barn_name = $3 returning id) insert into horsegpt.feed_items (plan_id, created_by, kind, product, amount, unit) select id, $2, 'hay', $4, 1, 'bales' from p", [barn, owner, horse, own.hay]);
  await sql("insert into horsegpt.inventory_items (barn_id, created_by, kind, name, unit, on_hand, use_per_day, reorder_days) values ($1, $2, 'hay', $3, 'bales', 2, 1, 14)", [barn, owner, own.hay]);
  await sql("insert into horsegpt.equipment (barn_id, created_by, kind, name) values ($1, $2, 'saddle', $3)", [barn, owner, own.saddle]);
  await sql("insert into horsegpt.checklists (barn_id, created_by, name, time_of_day, items) values ($1, $2, $3, 'morning', $4)", [barn, owner, own.round, JSON.stringify([{ key: "look", label: "Look every horse over", perHorse: true }])]);
  return { barn, name, horse, ...own };
}
/** This ranch's words are on the page and the other ranch's are nowhere on it. */
async function onlyOn(page: Page, shown: string, hidden: string) {
  await expect(page.getByText(shown).first()).toBeVisible();
  await expect(page.locator("main")).not.toContainText(hidden);
}

test.beforeAll(async ({ ranch }) => {
  const name = `${ranch.name} North`, tag = Date.now().toString(36).slice(-4);
  const [made] = await sql<{ id: string }>("insert into horsegpt.profiles (kind, slug, name, visibility, owner_id) values ('farm', 'sample-' || substr(md5(random()::text), 1, 10), $1, 'private', $2) returning id", [name, ranch.owner]);
  south = await fill(ranch.barn, ranch.name, ranch.owner, `Willow ${tag}`);
  north = await fill(made!.id, name, ranch.owner, `Juniper ${tag}`);
});

test("a link that names a ranch opens every barn screen on that ranch", async ({ owner: page }) => {
  await page.goto(`/barn/feed?barn=${north.barn}`);
  await expect(picker(page)).toHaveValue(north.barn);
  await onlyOn(page, north.horse, south.horse);
  // The page's own script keeps the pick; the next screen opens on that ranch once it has.
  await expect.poll(async () => (await page.context().cookies()).find((c) => c.name === "barn")?.value).toBe(north.barn);
  await page.goto("/barn/stock");
  await onlyOn(page, north.hay, south.hay);
  await page.goto("/barn/tack");
  await onlyOn(page, north.saddle, south.saddle);
  await page.goto("/barn");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${north.name}: barn care`);
  await onlyOn(page, north.round, south.round);
  await page.goto("/barn/feed?view=plans");
  await onlyOn(page, north.horse, south.horse);
});

test("the picker changes ranch and stays on the same screen", async ({ owner: page }) => {
  await page.goto("/barn/feed?view=plans");
  await picker(page).selectOption({ label: south.name });
  await onlyOn(page, south.horse, north.horse);
  await expect(page).toHaveURL(/view=plans/);
  for (const path of ["/barn/stock", "/barn/tack", "/barn/places", "/barn/checklists"]) {
    await page.goto(path);
    await expect(picker(page)).toHaveValue(south.barn);
    await fitsScreen(page);
  }
  await checkA11y(page, "checklists for one of two ranches");
});

test("a round is done when that ranch's horses are ticked, not the other ranch's", async ({ owner: page }) => {
  await page.goto(`/barn/checklists?barn=${north.barn}`);
  await onlyOn(page, north.round, south.round);
  const card = page.getByRole("listitem", { name: north.round });
  await card.getByRole("button", { name: /Look every horse over/ }).click();
  await expect(card.getByText(south.horse)).toHaveCount(0);
  await card.getByRole("button", { name: `${north.horse} is fine: Look every horse over` }).click();
  await expect(card.getByRole("button", { name: `Undo ${north.horse}, Look every horse over` })).toBeVisible();
});

test("the printed feed chart carries one ranch's name over only its own horses", async ({ owner: page }) => {
  await page.goto(`/print/barn-feed?view=sheet&barn=${south.barn}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${south.name}: feed chart`);
  await onlyOn(page, south.horse, north.horse);
  await page.goto(`/print/barn-feed?view=sheet&barn=${north.barn}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${north.name}: feed chart`);
  await onlyOn(page, north.horse, south.horse);
});

test("an order for one ranch leaves out what is low at the other", async ({ owner: page }) => {
  await page.goto(`/barn/orders?barn=${north.barn}`);
  await page.getByRole("button", { name: "Order what is running low" }).click();
  await expect(page.getByText(north.hay).first()).toBeVisible();
  const lines = await sql<{ name: string }>("select name from horsegpt.stock_order_lines where barn_id = $1", [north.barn]);
  expect(lines.map((l) => l.name)).toEqual([north.hay]);
});

test("a horse can be brought over from the other ranch", async ({ owner: page, ranch }) => {
  await sql("insert into horsegpt.barn_places (barn_id, created_by, kind, name) values ($1, $2, 'stall', 'North stall')", [north.barn, ranch.owner]);
  await page.goto(`/barn/places?barn=${north.barn}`);
  const here = page.getByRole("region", { name: "Where each horse is" });
  await expect(here).toContainText(north.horse);
  await expect(here).not.toContainText(south.horse);
  await page.getByText("Bring a horse from your other barns").click();
  await page.getByRole("button", { name: `Move ${south.horse} here` }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("combobox").first().selectOption({ label: "North stall (Stall)" });
  await sheet.getByRole("button", { name: /^(Save|Move)/ }).click();
  await expect(here).toContainText(south.horse);
});
