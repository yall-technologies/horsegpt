import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql, REAL, signInReal } from "./helpers";
import { seedCedarDraw } from "./w2b-seed";

// Barn care (wave 2, group b): daily checklists, feed board and plans, stalls and pastures with move history,
// stock with low warnings, tack with fit notes, ration calculator, blanket advice.
// In CI each test signs up a new member on the local Supabase, adds a farm page and a horse straight in the test database.
// Locally the same steps run against the dev stand-in: MOCK_SUPABASE=http://localhost:55701 BASE_URL=http://localhost:55702 npx playwright test w2b.spec.ts
// (the stand-in has a sample barn "Cedar Draw" with horses; weather comes from scripts/mock-riding.mjs).
const MOCK = process.env.MOCK_SUPABASE;
const HORSE = MOCK ? "Pepper" : "Sample Pony";
const baseOf = () => test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000";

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
  if (REAL) { await signInReal(page, baseOf()); return HORSE; }
  const email = await signUpMember(page, tag);
  await sql(`insert into horsegpt.profiles (kind, slug, name, owner_id) select 'farm', $2, 'Sample Farm', id from auth.users where email = $1`, [email, `sample-farm-${tag}-${Date.now()}`]);
  await sql(`insert into horsegpt.animals (owner_id, name, sex) select id, $2, 'gelding' from auth.users where email = $1`, [email, HORSE]);
  return HORSE;
}
/** Like member(), but the barn also has the sample "Cedar Draw" plans, ticks, stock, chores and shifts (a second member "Sample H." is on the team). */
async function deepMember(page: Page, tag: string): Promise<string> {
  return MOCK ? member(page, tag) : seedCedarDraw(page, tag);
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
  // The count shows at once; wait for the save to land before reloading (this was the 3-of-4 flake).
  await expect(page.getByTestId("tick-status")).toHaveText("Saved.");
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
  // Today shows the day's rounds as one-tap chores (components/barn/rounds-card.tsx), all ticked after "Mark all done".
  const rounds = page.getByRole("region", { name: "Today's rounds" });
  await expect(rounds.getByRole("heading", { name })).toBeVisible();
  for (const item of ["Water", "Feed", "Turnout"]) await expect(rounds.getByRole("checkbox", { name: item, checked: true })).toBeVisible();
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
  test.skip(!!MOCK, "Needs the real database: stock days-left and the shopping list come from the database (generated days_left column and feed-plan use); the mock does not compute them.");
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
  await expect(page.getByRole("region", { name: /Shopping list/ })).toContainText(name);
  await checkA11y(page, "stock-low");
  await page.goto("/barn");
  await expect(page.getByRole("region", { name: "Stock" })).toContainText(/running low/);
  await page.goto("/barn/stock");
  await page.getByRole("button", { name: `Edit ${name}` }).click();
  await dlg.getByLabel("On hand").fill("100");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("listitem", { name })).toContainText("About 50 days left");
  await expect(page.getByRole("region", { name: /Shopping list/ })).toHaveCount(0);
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
  await page.getByRole("button", { name: "Add an item" }).first().click();
  await dlg.getByLabel("Name").fill(name);
  await dlg.getByLabel("Fits horse").selectOption({ label: horse });
  await dlg.getByLabel("Brand (optional)").fill("Sample Saddle Co.");
  await dlg.getByLabel("Fit note (optional)").fill("Medium tree, thick pad, sits level.");
  await dlg.getByLabel("Serial number (optional)").fill("SS-0001");
  await dlg.getByRole("button", { name: "Add item" }).click();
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
  if (MOCK) await page.goto("/weather");
  if (!MOCK || (await page.getByRole("link", { name: "Set barn location" }).count())) {
    // A fresh member has no barn location yet. Go straight to the settings (a count() right after the page loads can run before the page has drawn its link).
    await page.goto("/settings#barn");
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

// ---- deeper barn tools (feed board TV and print, slow switch, rounds, barn map, team). Mock sample: scripts/mock-w2b.mjs.
test("feed board: what changed and who fed, the aisle TV screen, print chart and stall cards", async ({ page }) => {
  await deepMember(page, "feedtv");
  await page.goto("/barn/feed");
  await expect(page.getByText(/NEW: 2 lb less grain \(Ration balancer\) since today/).first()).toBeVisible();
  await expect(page.getByText(/Fed by/).first()).toBeVisible();
  await page.getByRole("link", { name: "Aisle TV screen" }).click();
  const tv = page.getByTestId("feed-tv");
  await expect(tv).toBeVisible();
  await expect(tv.getByText("Cedar Draw: feeding")).toBeVisible();
  await expect(tv.getByText("SOAKED")).toBeVisible();
  await expect(tv.getByText(/Fed by/).first()).toBeVisible();
  await expect(tv.getByText(/\d+ of \d+ fed/)).toBeVisible();
  await expect(tv.getByText(/updates by itself in \d+ seconds/)).toBeVisible();
  await expect(tv.getByRole("link", { name: "Leave the TV screen" })).toBeVisible();
  await checkA11y(page, "feed-tv");
  await page.goto("/print/barn-feed?view=sheet");
  await expect(page.getByRole("table", { name: "Feed chart" })).toContainText("Ration balancer");
  await page.goto("/print/barn-feed?view=cards");
  await expect(page.getByRole("region", { name: /Stall card for/ }).first()).toBeVisible();
});

test("feed plans: change an amount (shows as new), then switch feeds slowly", async ({ page }) => {
  test.skip(!!MOCK, "Needs the real database: the NEW change badge reads the feed plan change history the database keeps; the mock keeps none.");
  const dlg = page.getByRole("dialog");
  await deepMember(page, "feedswitch");
  await page.goto("/barn/feed?view=plans");
  await page.getByRole("button", { name: /^Change Coastal hay for Pepper, Morning/ }).click();
  await dlg.getByLabel("Amount").fill("4");
  await dlg.getByRole("button", { name: "Save change" }).click();
  await page.goto("/barn/feed");
  await expect(page.getByText(/NEW: 1 flakes more hay|NEW: 1 flake(s)? more/).first()).toBeVisible();
  await page.goto("/barn/feed?view=switch");
  await checkA11y(page, "feed-switch");
  await page.getByLabel("Horse", { exact: true }).selectOption({ label: "Rio" });
  await page.getByLabel("Feed to switch away from").selectOption({ label: "2 lb Senior feed (soaked)" });
  await page.getByLabel("New feed", { exact: true }).fill("Test pellets");
  await page.getByLabel("Full amount of new feed").fill("2");
  await page.getByLabel("Days").selectOption("8");
  const preview = page.getByLabel("Preview of the switch");
  await expect(preview).toContainText("25% more every other day");
  await expect(preview).toContainText("100% new");
  await expect(page.getByRole("link", { name: /University of Minnesota Extension/ })).toBeVisible();
  await page.getByRole("button", { name: "Write the switch plan" }).click();
  await expect(page.getByText(/Switch planned: \d+ dated feed items/)).toBeVisible();
  await page.goto("/barn/feed");
  await expect(page.getByText(/Switching feed: step 1 of 4, 25%/).first()).toBeVisible();
});

test("rounds: start from a night check, tick one horse fine and one with a problem, see who did what and the weekly share", async ({ page }) => {
  test.skip(!!MOCK, "Needs the real database: rounds progress comes from database functions (checklist/round ticks) the mock only answers with empty rows.");
  const dlg = page.getByRole("dialog");
  await deepMember(page, "roundsdeep");
  await page.goto("/barn/checklists");
  await expect(page.getByTestId("weekly-pct")).toBeVisible();
  await page.getByRole("button", { name: "Make a checklist" }).first().click();
  await dlg.getByRole("button", { name: "Night check" }).click();
  await expect(dlg.getByLabel("Things to check, one per line")).toHaveValue(/Look at every horse \*/);
  await dlg.getByLabel("Done by").fill("00:01");
  await page.getByRole("button", { name: "Save checklist" }).click();
  const card = page.getByRole("listitem", { name: "Night check" }).first();
  await expect(card).toBeVisible();
  await expect(page.getByRole("alert", { name: "Missed rounds" })).toContainText("Night check");
  await card.getByRole("button", { name: /Look at every horse/ }).click();
  await card.getByRole("button", { name: "Pepper is fine: Look at every horse" }).click();
  await expect(card.getByText("Tick each horse: 1 of")).toBeVisible();
  await card.getByRole("button", { name: "Something's wrong with Rio: Look at every horse" }).click();
  await card.getByLabel("What looked wrong with Rio").fill("Limping on the left front");
  await card.getByLabel("I took a photo of it").check();
  await card.getByRole("button", { name: "Save and tell the owner" }).click();
  await expect(page.getByText(/A note is on the horse's record/)).toBeVisible();
  await page.goto("/barn/checklists?view=history");
  await expect(page.getByText("Limping on the left front")).toBeVisible();
  await expect(page.getByText("Photo taken.").first()).toBeVisible();
  await checkA11y(page, "rounds-history");
  await page.goto("/barn");
  await expect(page.getByRole("alert", { name: "Missed rounds" })).toContainText("Night check");
});

test("barn map and turnout: warnings, rest days, horse notes, drag a place on the map", async ({ page }, info) => {
  const dlg = page.getByRole("dialog");
  await deepMember(page, "mapdeep");
  await page.goto("/barn/places");
  await checkA11y(page, "places-deep");
  await expect(page.getByRole("status", { name: "Turnout warnings" })).toContainText("Tuff kicks other horses");
  await expect(page.getByRole("status", { name: "Turnout warnings" })).toContainText("Rio is in season");
  await expect(page.getByRole("listitem", { name: "South pasture" }).getByTestId("rest")).toContainText("Resting 30 days");
  await expect(page.getByRole("listitem", { name: "South pasture" }).getByText("Rested")).toBeVisible();
  await expect(page.getByRole("group", { name: "Pick a day" })).toBeVisible();
  await page.getByRole("button", { name: "Turnout notes for Blue" }).click();
  await dlg.getByLabel("Bites or pins ears at others").check();
  await dlg.getByRole("button", { name: "Save notes" }).click();
  await expect(page.getByRole("status", { name: "Turnout warnings" })).toContainText("Blue bites or pins ears");
  if (info.project.name === "laptop") {
    const map = page.getByTestId("barn-map");
    await expect(map).toBeVisible();
    const tile = map.getByRole("button", { name: /^Stall 3/ });
    await tile.scrollIntoViewIfNeeded();
    const before = await tile.evaluate((e) => (e as HTMLElement).style.left);
    const b = (await tile.boundingBox())!;
    await page.mouse.move(b.x + 10, b.y + 10);
    await page.mouse.down();
    await page.mouse.move(b.x + 160, b.y + 90, { steps: 8 });
    await page.mouse.up();
    await expect(page.getByText("Saved where it sits on the map.")).toBeVisible();
    await page.reload();
    expect(await map.getByRole("button", { name: /^Stall 3/ }).evaluate((e) => (e as HTMLElement).style.left)).not.toBe(before);
  } else {
    // phones show the map too since bf9423a (drag or arrow keys); the emulator ignores mouse drags, so only check it shows
    await expect(page.getByTestId("barn-map")).toBeVisible();
  }
});

test("team: clock in and out, hand-off note, claim a chore, edit one day, shifts, hours report and CSV", async ({ page }) => {
  test.skip(!!MOCK, "Needs the real database: clock_in/clock_out and the hours report are database functions the mock only answers with empty rows.");
  await deepMember(page, "teamdeep");
  await page.goto("/barn/team?tab=mine");
  await checkA11y(page, "team-mine");
  await expect(page.getByRole("main").getByRole("heading", { name: "Today", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Clock in" }).click();
  await expect(page.getByTestId("clock-state")).toContainText("clocked in since");
  await page.getByRole("button", { name: "Clock out" }).click();
  await expect(page.getByTestId("clock-state")).toContainText("clocked out");
  await page.getByLabel("Note for the next shift").fill("Rio ate all her hay. Hay count is low.");
  await page.getByRole("button", { name: "Leave note" }).click();
  await expect(page.getByRole("list", { name: "Recent hand-off notes" })).toContainText("Hay count is low");
  await page.goto("/barn/team?tab=chores");
  await page.getByRole("button", { name: "Take this chore: Scrub water troughs" }).first().click();
  await expect(page.getByText("It's yours now.").first()).toBeVisible();
  await page.getByRole("button", { name: "Edit chore: Evening feed" }).first().click();
  const form = page.getByRole("form", { name: "Edit Evening feed" });
  await form.getByLabel("Chore").fill("Evening feed, early");
  await form.getByRole("button", { name: "Save for this day only" }).click();
  await expect(page.getByText(/Changed for that day only/)).toBeVisible();
  await page.goto("/barn/team?tab=shifts");
  await checkA11y(page, "team-shifts");
  await expect(page.getByRole("list", { name: "Shifts this week" })).toContainText(/\d{1,2}:00 [AP]M to \d{1,2}:00 [AP]M/);
  await page.getByLabel("Starts").fill("08:00");
  await page.getByLabel("Ends").fill("12:00");
  await page.getByRole("checkbox", { name: "Sample H." }).check();
  await page.getByRole("button", { name: "Add shift" }).click();
  await expect(page.getByText("Shift added.")).toBeVisible();
  await page.goto("/barn/team?tab=hours");
  await checkA11y(page, "team-hours");
  await expect(page.getByRole("table", { name: "Hours this week" })).toContainText("Sample H.");
  const csv = await page.getByRole("link", { name: "Download the hours (CSV)" }).getAttribute("href");
  const res = await page.request.get(csv!);
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain("Person,");
});
