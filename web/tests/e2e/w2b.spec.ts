import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Barn care (wave 2, group b): daily checklists, feed board and plans, stalls and pastures with move history,
// stock with low warnings, tack with fit notes, ration calculator, blanket advice.
// In CI each test signs up a new member on the local Supabase, adds a farm page and a horse straight in the test database.
// Locally the same steps run against the dev stand-in: MOCK_SUPABASE=http://localhost:55701 BASE_URL=http://localhost:55702 npx playwright test w2b.spec.ts
// (the stand-in has a sample barn "Cedar Draw" with horses; weather comes from scripts/mock-riding.mjs).
const MOCK = process.env.MOCK_SUPABASE;
const HORSE = MOCK ? "Pepper" : "Sample Pony";

async function member(page: Page, tag: string): Promise<string> {
  if (MOCK) {
    await fetch(`${MOCK}/__care?mode=normal`);
    await fetch(`${MOCK}/__riding?empty=0`);
    await fetch(`${MOCK}/__weather?mode=normal`);
    await fetch(`${MOCK}/__w2b?missing=0`);
    const c = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
    const base = test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000";
    await page.context().addCookies([{ name: c.name, value: c.value, url: base }, { name: "tz", value: "America/Chicago", url: base }]);
    return HORSE;
  }
  const email = await signUpMember(page, tag);
  await sql(`insert into horsegpt.profiles (kind, slug, name, owner_id) select 'farm', $2, 'Sample Farm', id from auth.users where email = $1`, [email, `sample-farm-${tag}-${Date.now()}`]);
  await sql(`insert into horsegpt.animals (owner_id, name, sex) select id, $2, 'gelding' from auth.users where email = $1`, [email, HORSE]);
  return HORSE;
}
const uniq = (s: string) => `${s} ${Math.random().toString(36).slice(2, 6)}`;

test("daily rounds: make a checklist, tick items (saved on reload), mark all done, see it on Today, delete it", async ({ page }) => {
  const dlg = page.getByRole("dialog");
  await member(page, "rounds");
  const name = uniq("Rounds test");
  await page.goto("/barn/checklists");
  await checkA11y(page, "checklists");
  await page.getByRole("button", { name: "Make a checklist" }).first().click();
  await dlg.getByLabel("Name").fill(name);
  await dlg.getByLabel("Things to check, one per line").fill("Water\nFeed\nTurnout");
  await page.getByRole("button", { name: "Save checklist" }).click();
  const card = page.getByRole("listitem", { name }).first();
  await expect(card).toBeVisible();
  await expect(card.getByText("0 of 3 done")).toBeVisible();
  await card.getByRole("checkbox", { name: "Water" }).click();
  await expect(card.getByRole("checkbox", { name: "Water" })).toHaveAttribute("aria-checked", "true");
  await expect(card.getByText("1 of 3 done")).toBeVisible();
  await page.reload();
  await expect(card.getByText("1 of 3 done")).toBeVisible();
  await expect(card.getByRole("checkbox", { name: "Water" })).toHaveAttribute("aria-checked", "true");
  await checkA11y(page, "checklists-ticked");
  await card.getByText("All done, with a note").click();
  await card.getByLabel("Something was different today").check();
  await card.getByRole("button", { name: "Mark all done" }).click();
  await expect(card.getByText("3 of 3 done")).toBeVisible();
  await expect(card.getByText("All done", { exact: true })).toBeVisible();
  await page.goto("/today");
  const rounds = page.getByRole("region", { name: "Barn rounds" });
  await expect(rounds.getByText(name)).toBeVisible();
  await expect(rounds.getByText("3 of 3 done").first()).toBeVisible();
  await page.goto("/barn/checklists");
  await page.getByRole("listitem", { name }).first().getByRole("button", { name: `Edit ${name}` }).click();
  await dlg.getByLabel("Name").fill(`${name} edited`);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: `${name} edited` })).toBeVisible();
  await page.getByRole("button", { name: `Edit ${name} edited` }).click();
  await page.getByRole("button", { name: "Delete checklist" }).click();
  await page.getByRole("button", { name: "Tap again to delete" }).click();
  await expect(page.getByRole("heading", { name: `${name} edited` })).toHaveCount(0);
});

test("feeding: add a feed plan, tick the horse on the feed board, it stays ticked, untick", async ({ page }) => {
  const dlg = page.getByRole("dialog");
  const horse = await member(page, "feeding");
  const hay = uniq("Test hay");
  await page.goto("/barn/feed?view=plans");
  await checkA11y(page, "feed-plans");
  await page.getByRole("button", { name: "Add feed", exact: true }).click();
  await dlg.getByLabel("Horse").selectOption({ label: horse });
  await dlg.getByLabel("Feeding").selectOption("noon");
  await dlg.getByLabel("What").fill(hay);
  await dlg.getByLabel("Amount").fill("2");
  await dlg.getByLabel("Unit").fill("flakes");
  await page.getByRole("button", { name: "Add to plan" }).click();
  await expect(page.getByText(`2 flakes ${hay}`)).toBeVisible();
  await page.goto("/barn/feed");
  await checkA11y(page, "feed-board");
  const row = page.getByRole("checkbox", { name: `${horse}, Noon` });
  await expect(row).toContainText(`2 flakes ${hay}`);
  await expect(row).toHaveAttribute("aria-checked", "false");
  await expect(page.getByTestId("fed-noon")).toHaveText(/^0 of \d+ fed$/);
  await row.click();
  await expect(row).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("fed-noon")).toHaveText(/^1 of \d+ fed$/);
  await page.reload();
  await expect(page.getByRole("checkbox", { name: `${horse}, Noon` })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("checkbox", { name: `${horse}, Noon` }).click();
  await expect(page.getByRole("checkbox", { name: `${horse}, Noon` })).toHaveAttribute("aria-checked", "false");
  await page.goto("/barn/feed?view=plans");
  await page.getByRole("button", { name: new RegExp(`^Remove ${hay} from ${horse}, Noon`) }).click();
  await expect(page.getByText(`2 flakes ${hay}`)).toHaveCount(0);
});

test("stalls and pastures: add places, move a horse, move it again, see the history", async ({ page }) => {
  const dlg = page.getByRole("dialog");
  const horse = await member(page, "places");
  const north = uniq("Test pasture"), stall = uniq("Test stall");
  await page.goto("/barn/places");
  await checkA11y(page, "places");
  for (const [n, kind] of [[north, "pasture"], [stall, "stall"]] as const) {
    await page.getByRole("button", { name: "Add a stall or pasture" }).first().click();
    await dlg.getByLabel("Name").fill(n);
    await dlg.getByLabel("Kind").selectOption(kind);
    await page.getByRole("button", { name: "Add place" }).click();
    await expect(page.getByRole("heading", { name: n })).toBeVisible();
  }
  await page.getByRole("button", { name: `Move ${horse}`, exact: true }).click();
  await dlg.getByLabel("Move to").selectOption({ label: `${north} (Pasture)` });
  await page.getByRole("button", { name: "Move horse" }).click();
  await expect(page.getByRole("listitem", { name: north }).getByText(horse)).toBeVisible();
  await expect(page.getByText(new RegExp(`${north} since`))).toBeVisible();
  await page.getByRole("button", { name: `Move ${horse}`, exact: true }).click();
  await dlg.getByLabel("Move to").selectOption({ label: `${stall} (Stall)` });
  await page.getByRole("button", { name: "Move horse" }).click();
  await expect(page.getByRole("listitem", { name: stall }).getByText(horse)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("listitem", { name: stall }).getByText(horse)).toBeVisible();
  await page.getByRole("button", { name: `History for ${horse}` }).click();
  const hist = page.getByRole("list", { name: "Moves, newest first" });
  await expect(hist.getByRole("listitem").filter({ hasText: stall })).toContainText("now");
  await expect(hist.getByRole("listitem").filter({ hasText: north })).not.toContainText("now");
  await checkA11y(page, "places-history");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: `Edit ${stall}` }).click();
  await page.getByRole("button", { name: "Delete place" }).click();
  await page.getByRole("button", { name: "Tap again to delete" }).click();
  await expect(page.getByRole("heading", { name: stall })).toHaveCount(0);
});

test("stock: add hay, see the low warning, restock it, delete", async ({ page }) => {
  const dlg = page.getByRole("dialog");
  await member(page, "stock");
  const name = uniq("Test hay stock");
  await page.goto("/barn/stock");
  await checkA11y(page, "stock");
  await page.getByRole("button", { name: "Add stock" }).first().click();
  await dlg.getByLabel("Name").fill(name);
  await dlg.getByLabel("Counted in").fill("bales");
  await dlg.getByLabel("On hand").fill("4");
  await dlg.getByLabel("Use per day").fill("2");
  await dlg.getByRole("button", { name: "Add stock" }).click();
  const card = page.getByRole("listitem", { name });
  await expect(card).toContainText("About 2 days left");
  await expect(card.getByText("Low", { exact: true })).toBeVisible();
  await expect(page.getByRole("alert", { name: "Running low" })).toContainText(name);
  await checkA11y(page, "stock-low");
  await page.goto("/barn");
  await expect(page.getByRole("region", { name: "Stock" })).toContainText(/running low/);
  await page.goto("/barn/stock");
  await page.getByRole("button", { name: `Edit ${name}` }).click();
  await dlg.getByLabel("On hand").fill("100");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("listitem", { name })).toContainText("About 50 days left");
  await expect(page.getByRole("alert", { name: "Running low" }).filter({ hasText: name })).toHaveCount(0);
  await page.getByRole("button", { name: `Edit ${name}` }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Tap again to delete" }).click();
  await expect(page.getByRole("listitem", { name })).toHaveCount(0);
});

test("tack: add a saddle with a fit note for a horse, change it, delete it", async ({ page }) => {
  const dlg = page.getByRole("dialog");
  const horse = await member(page, "tack");
  const name = uniq("Test saddle");
  await page.goto("/barn/tack");
  await checkA11y(page, "tack");
  await page.getByRole("button", { name: "Add tack" }).first().click();
  await dlg.getByLabel("Name").fill(name);
  await dlg.getByLabel("Fits horse").selectOption({ label: horse });
  await dlg.getByLabel("Brand (optional)").fill("Sample Saddle Co.");
  await dlg.getByLabel("Fit note (optional)").fill("Medium tree, thick pad, sits level.");
  await dlg.getByLabel("Serial number (optional)").fill("SS-0001");
  await dlg.getByRole("button", { name: "Add tack" }).click();
  const card = page.getByRole("listitem", { name });
  await expect(card).toContainText(`Fits ${horse}`);
  await expect(card).toContainText("Medium tree, thick pad, sits level.");
  await expect(card).toContainText("SS-0001");
  await page.reload();
  await expect(page.getByRole("listitem", { name })).toContainText(`Fits ${horse}`);
  await checkA11y(page, "tack-added");
  await page.getByRole("button", { name: `Edit ${name}` }).click();
  await dlg.getByLabel("Fit note (optional)").fill("Needs a half pad on the left.");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("listitem", { name })).toContainText("Needs a half pad on the left.");
  await page.getByRole("button", { name: `Edit ${name}` }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Tap again to delete" }).click();
  await expect(page.getByRole("listitem", { name })).toHaveCount(0);
});

test("ration calculator: ranges for a 1,000 lb horse, bad weight, save as a feed plan", async ({ page }) => {
  const horse = await member(page, "ration");
  await page.goto("/tools/ration");
  await expect(page.getByText("Enter the horse's weight to see the daily ranges.")).toBeVisible();
  await checkA11y(page, "ration-empty");
  await page.getByLabel(/Body weight/).fill("40");
  await expect(page.getByText(/between 100 and 3,000/)).toBeVisible();
  await page.getByLabel(/Body weight/).fill("1000");
  await page.getByLabel("How hard does the horse work?").selectOption("moderate");
  await expect(page.getByTestId("forage")).toHaveText("15 to 22 lb");
  await expect(page.getByTestId("concentrate")).toHaveText("6 to 10 lb");
  await expect(page.getByTestId("water")).toHaveText("7 to 13 gallons");
  await page.getByLabel("Hot weather (more water)").check();
  await expect(page.getByTestId("water")).toHaveText("10.5 to 19.5 gallons");
  await checkA11y(page, "ration-result");
  await page.getByLabel("Horse", { exact: true }).selectOption({ label: horse });
  await page.getByLabel("Night").check();
  await page.getByRole("button", { name: "Save as feed plan" }).click();
  await expect(page.getByText("Saved as a feed plan: 3 feedings.")).toBeVisible();
  await page.goto("/barn/feed?view=plans");
  const card = page.getByRole("listitem", { name: horse });
  await expect(card).toContainText("Concentrate");
  await expect(card.getByText(/lb Hay/).first()).toBeVisible();
  // clean up the night plan so the horse's board stays tidy
  for (const t of ["Morning", "Evening", "Night"]) {
    for (let n = 0; n < 2; n++) {
      const b = page.getByRole("button", { name: new RegExp(`^Remove (Hay|Concentrate) from ${horse}, ${t}`) }).first();
      if (await b.count()) { await b.click(); await page.waitForTimeout(300); }
    }
  }
});

test("blanket advice: weather is read, and clipping the horse changes the answer", async ({ page }) => {
  await member(page, "blanket");
  await page.goto("/weather");
  if (await page.getByRole("link", { name: "Set barn location" }).count()) {
    await page.getByRole("link", { name: "Set barn location" }).click();
    await page.getByLabel("US ZIP code or town").fill("76086");
    await page.getByRole("button", { name: "Save barn location" }).click();
    await expect(page.getByText(/Barn location saved: 76086/)).toBeVisible();
    await page.goto("/weather");
  }
  const panel = page.getByRole("region", { name: "Blanket advice" });
  await expect(panel.getByTestId("blanket-headline")).toBeVisible();
  await panel.getByLabel("Clipped?").selectOption("none");
  await panel.getByLabel("Body condition").selectOption("heavy");
  const before = await panel.getByTestId("blanket-headline").innerText();
  await panel.getByLabel("Clipped?").selectOption("full");
  await panel.getByLabel("Body condition").selectOption("thin");
  const after = await panel.getByTestId("blanket-headline").innerText();
  expect(after).not.toEqual(before);
  await expect(panel.getByTestId("blanket-headline")).toContainText(/blanket/i);
  await expect(panel.getByRole("link", { name: /Extension/ }).first()).toBeVisible();
  await checkA11y(page, "weather-blanket");
  await page.goto("/barn");
  await expect(page.getByRole("region", { name: "Blanket advice" })).toBeVisible();
});
