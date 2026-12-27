import { test, expect } from "@playwright/test";
import { signUpMember, sql } from "./helpers";
import { addHorse, checkA11y, inDays, joinAs, noSideScroll, shot, userId } from "./wave6-travel-helpers";
// Trips: the full plan (route, truck, fuel), stops, somebody else's horse, check-ins, the haul sheet, a copy, an edit and delete;
// then a trip two members share.

test("plan the whole haul: truck and fuel, stops, another horse, check-ins, the sheet, a copy and an edit", async ({ page }, info) => {
  test.slow();
  const email = await signUpMember(page, "haul");
  await addHorse(email, "Sample Comet", "Comet");
  await page.goto("/travel/rigs");
  await page.getByLabel("What is it?").selectOption("truck");
  await page.getByLabel("Name", { exact: true }).fill("White dually");
  await page.getByRole("button", { name: "Add it" }).click();
  await expect(page.getByRole("link", { name: /White dually/ })).toBeVisible();

  await page.goto("/travel/trips/new");
  await page.getByLabel("Trip name").fill("Sample winter series");
  await page.getByLabel("What's it for? (optional)").selectOption("show");
  await page.getByLabel("Leave on").fill(inDays(2));
  await page.getByLabel("Home on (optional)").fill(inDays(4));
  await page.getByLabel("Leaving at (optional)").fill("06:30");
  await page.getByLabel("Leaving from (state)").selectOption("OK");
  await page.getByLabel("State 1").selectOption("TX");
  await page.getByLabel("Where you're going (optional)").fill("Sample Coliseum");
  await page.getByLabel("Comet").check();
  await page.getByText("Route, truck and fuel (optional)").click();
  await page.getByLabel("Starting point (town or ZIP)").fill("Ada, OK");
  await page.getByLabel("Truck", { exact: true }).selectOption({ label: "White dually" });
  await page.getByLabel("Miles one way, if you know them").fill("550");
  await page.getByLabel("Miles per gallon with the trailer").fill("11");
  await page.getByLabel("Fuel price a gallon").fill("3.50");
  await checkA11y(page, "trip-new-open");
  await shot(page, info, "trip-new");
  await page.getByRole("button", { name: "Save trip" }).click();
  await expect(page.getByRole("heading", { name: "Sample winter series" })).toBeVisible();

  const drive = page.getByRole("region", { name: "The drive" });
  await expect(drive.getByText("about 10 hours", { exact: false }).first()).toBeVisible(); // 550 miles at 55
  await expect(drive.getByText(/about \$175/)).toBeVisible(); // 550 / 11 x 3.50
  await expect(drive.getByRole("heading", { name: "Weather on the way" })).toBeVisible();
  await expect(page.getByText("6:30", { exact: false }).first()).toBeVisible();

  const stops = page.getByRole("region", { name: "Stops on the way" });
  const addStop = stops.locator("details", { has: page.locator("summary", { hasText: /^Add a stop$/ }) });
  await addStop.locator("summary").click();
  for (const [name, reason] of [["Sample fuel stop", "fuel"], ["Sample layover", "overnight"]]) {
    await addStop.getByLabel("What it's for").selectOption(reason);
    await addStop.getByLabel("Name of the stop").fill(name);
    await addStop.getByLabel("Town and state").fill("Sample Town, TX");
    if (reason === "overnight") { await addStop.getByLabel("Nights").fill("1"); await addStop.getByLabel("It’s booked").check(); await addStop.getByLabel("Confirmation number").fill("AB12"); }
    await addStop.getByRole("button", { name: "Add this stop" }).click();
    await expect(stops.getByRole("listitem").filter({ hasText: name })).toBeVisible();
    await expect(addStop.getByLabel("Name of the stop")).toHaveValue("");
  }
  await stops.getByRole("button", { name: /Move up ?: Sample layover/ }).click();
  await expect(stops.getByRole("listitem").first()).toContainText("Sample layover");
  await stops.getByRole("button", { name: /We're here ?: Sample layover/ }).click();
  await expect(stops.getByRole("listitem").first().getByText("Been here")).toBeVisible();
  await stops.getByRole("listitem").nth(1).locator("summary").click();
  await stops.getByRole("listitem").nth(1).getByLabel("Name of the stop").fill("Sample truck stop");
  await stops.getByRole("listitem").nth(1).getByRole("button", { name: "Save stop" }).click();
  await expect(stops.getByRole("listitem").nth(1)).toContainText("Sample truck stop");

  const horses = page.getByRole("region", { name: "Horses", exact: true });
  await horses.getByRole("button", { name: /Mark loaded ?: Comet/ }).click();
  await expect(horses.getByText("Loaded", { exact: true })).toBeVisible();
  await horses.getByText("Add somebody else’s horse").click();
  const other = horses.locator("details", { hasText: "Add somebody else’s horse" });
  await other.getByLabel("Horse's name").fill("Sample Daisy");
  await other.getByLabel("Whose horse it is").fill("A neighbor");
  await other.getByLabel("Feed notes").fill("One flake, no grain");
  await other.getByRole("button", { name: "Add this horse" }).click();
  await expect(horses.getByText("Belongs to A neighbor")).toBeVisible();

  const road = page.getByRole("region", { name: "Road check-in" });
  await road.getByLabel("Note with your check-in (optional)").fill("Left on time");
  await road.getByRole("button", { name: "We're on the road" }).click();
  await expect(road.getByText("Left on time")).toBeVisible();
  await expect(road.getByRole("button", { name: "Arrived" })).toBeVisible();
  await noSideScroll(page);
  await checkA11y(page, "trip-full");
  await shot(page, info, "trip-full");
  const [t] = await sql<{ road_status: string; miles: number }>("select road_status, miles from horsegpt.trips where created_by = $1", [await userId(email)]);
  expect(t).toEqual({ road_status: "on_road", miles: 550 });

  const tripUrl = page.url().split("?")[0];
  await page.getByRole("link", { name: "Haul sheet" }).click();
  await expect(page.getByRole("heading", { name: "Who to call" })).toBeVisible();
  await expect(page.getByText("One flake, no grain")).toBeVisible();
  await expect(page.getByText(/confirmation AB12/)).toBeVisible();
  await noSideScroll(page);
  await checkA11y(page, "trip-sheet");
  await shot(page, info, "trip-sheet");

  await page.goto(tripUrl);
  await page.getByRole("link", { name: "Plan this again" }).click();
  await expect(page.getByLabel("Trip name")).toHaveValue("Sample winter series");
  await expect(page.getByLabel("Leave on")).toHaveValue("");
  await page.getByLabel("Trip name").fill("Sample spring series");
  await page.getByLabel("Leave on").fill(inDays(40));
  await page.getByRole("button", { name: "Save trip" }).click();
  await expect(page.getByRole("heading", { name: "Sample spring series" })).toBeVisible();
  await expect(page.getByText(/The weather for this trip shows here from/)).toBeVisible();
  await page.getByRole("link", { name: "Edit trip" }).click();
  await checkA11y(page, "trip-edit");
  await page.getByLabel("Trip name").fill("Sample May series");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "Sample May series" })).toBeVisible();
  await page.getByRole("button", { name: "Delete trip" }).click();
  await page.getByRole("button", { name: "Tap again to delete this trip" }).click();
  await expect(page).toHaveURL(/\/travel$/);
  await expect(page.getByRole("link", { name: /Sample May series/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Sample winter series/ })).toBeVisible();
});

test("share a trip: the driver says yes, sees it, checks in and marks a horse; the rider says no", async ({ page, browser }, info) => {
  test.slow();
  const owner = await joinAs(page, "Olive");
  await addHorse(owner.email, "Sample Comet", "Comet");
  await page.goto("/travel/trips/new");
  await page.getByLabel("Trip name").fill("Sample shared haul");
  await page.getByLabel("Leave on").fill(inDays(3));
  await page.getByLabel("Comet").check();
  await page.getByLabel("Notes (optional)").fill("Gate code is on the sheet");
  await page.getByRole("button", { name: "Save trip" }).click();
  await expect(page.getByText("Trip saved.")).toBeVisible();
  const tripPath = new URL(page.url()).pathname;

  const ctx = await browser.newContext({ ...info.project.use });
  const p2 = await ctx.newPage();
  const driver = await joinAs(p2, "Dana");
  // Before being asked, the trip isn't there for them.
  await p2.goto(tripPath);
  await expect(p2.getByRole("heading", { name: "Sample shared haul" })).toHaveCount(0);
  await expect(p2.getByRole("heading", { name: /find|found/i })).toBeVisible();

  const people = page.getByRole("region", { name: "Who’s going" });
  await people.getByText("Add someone").click();
  await people.getByLabel("Their name").fill(driver.first);
  await people.getByRole("button", { name: "Search" }).click();
  await people.getByRole("radio", { name: new RegExp(driver.first) }).check();
  await people.getByLabel("What they're doing").selectOption("driver");
  await checkA11y(page, "trip-add-person");
  await people.getByRole("button", { name: "Add to the trip" }).click();
  await expect(people.getByText("Asked", { exact: true })).toBeVisible();

  await p2.goto("/travel");
  await p2.getByRole("link", { name: /Sample shared haul/ }).click();
  await expect(p2.getByText(/asked you along/)).toBeVisible();
  await expect(p2.getByText("Gate code is on the sheet")).toHaveCount(0);
  await checkA11y(p2, "trip-asked");
  await shot(p2, info, "trip-asked");
  await p2.getByRole("button", { name: "Yes, I’m in" }).click();
  await expect(p2.getByText("Gate code is on the sheet")).toBeVisible();
  await p2.getByRole("button", { name: /Mark loaded ?: Comet/ }).click();
  await expect(p2.getByRole("region", { name: "Horses", exact: true }).getByText("Loaded", { exact: true })).toBeVisible();
  await p2.getByLabel("Note with your check-in (optional)").fill("Rolling now");
  await p2.getByRole("button", { name: "We're on the road" }).click();
  await expect(p2.getByText("Rolling now")).toBeVisible();
  await noSideScroll(p2);
  await checkA11y(p2, "trip-shared");
  await shot(p2, info, "trip-shared");

  await page.goto(tripPath);
  await expect(page.getByText("Rolling now")).toBeVisible();
  await expect(page.getByRole("region", { name: "Who’s going" }).getByText("Coming", { exact: true })).toBeVisible();
  await p2.getByRole("button", { name: "Leave this trip" }).click();
  await expect(p2.getByRole("button", { name: "Tap again to leave this trip" })).toBeVisible();
  await shot(p2, info, "trip-leave");
  await p2.getByRole("button", { name: "Tap again to leave this trip" }).click();
  await expect(p2).toHaveURL(/\/travel$/);
  await p2.goto(tripPath);
  await expect(p2.getByRole("heading", { name: "Sample shared haul" })).toHaveCount(0);
  await expect(p2.getByRole("heading", { name: /find|found/i })).toBeVisible();

  // Asked again as a rider, the same member says no: the trip closes for them and the owner sees it.
  await page.goto(tripPath);
  await expect(people.getByText("Coming", { exact: true })).toHaveCount(0);
  await people.getByText("Add someone").click();
  await people.getByLabel("Their name").fill(driver.first);
  await people.getByRole("button", { name: "Search" }).click();
  await people.getByRole("radio", { name: new RegExp(driver.first) }).check();
  await people.getByLabel("What they're doing").selectOption("rider");
  await people.getByRole("button", { name: "Add to the trip" }).click();
  await expect(people.getByText("Asked", { exact: true })).toBeVisible();
  await p2.goto(tripPath);
  await p2.getByRole("button", { name: "No thanks" }).click();
  await expect(p2).toHaveURL(/\/travel$/);
  await expect(p2.getByRole("link", { name: /Sample shared haul/ })).toHaveCount(0);
  await shot(p2, info, "trip-declined-rider");
  await page.goto(tripPath);
  await expect(people.getByText("Can't come", { exact: true })).toBeVisible();
  await expect(people.getByText(/sees this until/)).toHaveCount(0);
  await shot(page, info, "trip-declined-owner");
  await ctx.close();
});
