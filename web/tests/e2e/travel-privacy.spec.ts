import { test, expect } from "@playwright/test";
import { signUpMember, sql } from "./helpers";
import { checkA11y, inDays, joinAs, makeAdmin, noSideScroll, shot, userId } from "./wave6-travel-helpers";
import { asMember, bring, doneHaul, makeTeen, makeTrip, secondPage, signIn } from "./travel-review-helpers";
// Who sees what on a trip and the hauling board: under 18s, blocks, linked parents, barn trips, reported reviews and other people's horses.

const SPOT = { latitude: 32.75123, longitude: -97.80456 };

test("a teen driver's place, words and name reach the owner they follow, not a stranger on the trip; the parent sees it all", async ({ page, browser }, info) => {
  test.slow();
  const owner = await joinAs(page, "Olive"), ownerId = await userId(owner.email);
  const b = await secondPage(browser, info), c = await secondPage(browser, info), d = await secondPage(browser, info);
  const stranger = await joinAs(b.page, "Stan"), parent = await joinAs(d.page, "Paula");
  const teen = await makeTeen(`Tina${owner.first.slice(5)}`, await userId(parent.email), [ownerId]);
  const trip = await makeTrip(owner.email, "Sample youth haul");
  await bring(ownerId, trip, teen.id, "driver");
  await bring(ownerId, trip, await userId(stranger.email), "follower");

  await signIn(c.page, teen, `/travel/trips/${trip}`);
  await c.ctx.grantPermissions(["geolocation"]);
  await c.ctx.setGeolocation(SPOT);
  await c.page.getByRole("button", { name: "Add where I am" }).click();
  await expect(c.page.getByText("Your place is added.", { exact: false })).toBeVisible();
  await c.page.getByLabel("Note with your check-in (optional)").fill("Parked by the red barn");
  await c.page.getByRole("button", { name: "We're on the road" }).click();
  await expect(c.page.getByText("Parked by the red barn")).toBeVisible();

  const road = (p: typeof page) => p.getByRole("region", { name: "Road check-in" });
  await page.goto(`/travel/trips/${trip}`);
  await expect(road(page).getByText("Parked by the red barn")).toBeVisible();
  await expect(road(page).getByRole("link", { name: /Show on map/ })).toHaveAttribute("href", /32\.75123/);

  await b.page.goto(`/travel/trips/${trip}`);
  await expect(road(b.page).getByText(/Young rider T\. S\./)).toBeVisible();
  await expect(road(b.page).getByRole("link", { name: /Show on map/ })).toHaveCount(0);
  for (const secret of [teen.first, "red barn", "32.75123"]) expect(await b.page.content()).not.toContain(secret);
  await checkA11y(b.page, "trip-stranger");
  await shot(b.page, info, "trip-stranger-sees-teen");
  await b.page.goto("/notifications");
  await expect(b.page.locator("main")).toContainText("Sample youth haul");
  for (const secret of [teen.first, "red barn"]) expect(await b.page.content()).not.toContain(secret);

  // The parent's page, under Travel.
  await d.page.goto(`/parent/${teen.id}`);
  await d.page.getByRole("navigation", { name: "Show" }).getByRole("link", { name: "Travel", exact: true }).click();
  await expect(d.page).toHaveURL(/show=travel/);
  const seen = d.page.locator("main li");
  await expect(seen.filter({ hasText: "Was asked on a trip" }).filter({ hasText: "Sample youth haul" })).toBeVisible();
  await expect(seen.filter({ hasText: "Trip check-in" }).filter({ hasText: "Parked by the red barn" })).toContainText("32.75123");
  const at = new Date().toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" });
  await expect(seen.filter({ hasText: "Trip check-in" })).toContainText(at); // the parent's own day, not UTC's
  await noSideScroll(d.page);
  await checkA11y(d.page, "parent-travel");
  await shot(d.page, info, "parent-travel");
  for (const x of [b, c, d]) await x.ctx.close();
});

test("a teen who stops following an adult closes their trip to that adult; a driver's block hides their place", async ({ page, browser }, info) => {
  test.slow();
  const coach = await joinAs(page, "Carl"), coachId = await userId(coach.email);
  const b = await secondPage(browser, info);
  const parent = await joinAs(b.page, "Paula"), parentId = await userId(parent.email);
  const teen = await makeTeen(`Tina${coach.first.slice(4)}`, parentId, [coachId]);
  const trip = await makeTrip(teen.email, "Sample teen trip", { destination: "Sample Arena" });
  await bring(teen.id, trip, coachId, "follower");
  await page.goto(`/travel/trips/${trip}`);
  await expect(page.getByText("Sample Arena").first()).toBeVisible();
  await sql("delete from horsegpt.follows where follower = $1 and target_id = $2", [teen.id, coachId]);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Sample teen trip" })).toHaveCount(0);
  await expect(page.getByText("Sample Arena")).toHaveCount(0);
  await page.goto("/travel");
  await expect(page.getByRole("link", { name: /Sample teen trip/ })).toHaveCount(0);

  // Two adults on a third member's trip: the driver blocks the follower.
  const c = await secondPage(browser, info);
  const owner = await joinAs(c.page, "Olive"), ownerId = await userId(owner.email);
  const haul = await makeTrip(owner.email, "Sample blocked haul");
  await bring(ownerId, haul, parentId, "driver");
  await bring(ownerId, haul, coachId, "follower");
  await sql("insert into horsegpt.blocks (blocker, blocked) values ($1, $2)", [parentId, coachId]);
  await asMember(parentId, "select horsegpt.trip_update_add($1, 'stopped', 'Fuel by the red barn', 32.75123, -97.80456)", [haul]);
  await page.goto(`/travel/trips/${haul}`);
  await expect(page.getByRole("heading", { name: "Sample blocked haul" })).toBeVisible();
  for (const secret of [parent.first, "red barn", "32.75123"]) expect(await page.content()).not.toContain(secret);
  await c.page.goto(`/travel/trips/${haul}`);
  await expect(c.page.getByText("Fuel by the red barn")).toBeVisible();
  await b.ctx.close(); await c.ctx.close();
});

test("a barn trip says the barn's team sees the check-ins; a plain one doesn't", async ({ page }, info) => {
  const email = await signUpMember(page, "barntrip"), uid = await userId(email);
  const [barn] = await sql<{ id: string }>("insert into horsegpt.profiles (owner_id, kind, slug, name) values ($1, 'farm', $2, 'Sample Travel Barn') returning id", [uid, `sample-travel-${uid.slice(0, 8)}`]);
  const own = await makeTrip(email, "Sample own trip"), shared = await makeTrip(email, "Sample barn trip", { barn_id: barn.id });
  const road = page.getByRole("region", { name: "Road check-in" });
  await page.goto(`/travel/trips/${own}`);
  await expect(road.getByText("Everyone who said yes to this trip gets these.", { exact: true })).toBeVisible();
  await page.goto(`/travel/trips/${shared}`);
  await expect(road.getByText(/everyone on the barn.s team can see them too, with your note and your spot on the map/)).toBeVisible();
  await checkA11y(page, "trip-barn");
  await shot(page, info, "trip-barn");
});

test("a haul review and a stop review are reported; staff hide one and leave the other up", async ({ page, browser }, info) => {
  test.slow();
  const hauler = await joinAs(page, "Hank"), haulerId = await userId(hauler.email);
  const b = await secondPage(browser, info), c = await secondPage(browser, info);
  const rider = await joinAs(b.page, "Rita"), riderId = await userId(rider.email);
  const tag = Math.floor(Math.random() * 1e6), unkind = `Sample unkind words ${tag}`, fair = `Sample fair words ${tag}`;
  await asMember(riderId, "select horsegpt.haul_review_save($1, 1, $2)", [await doneHaul(haulerId, riderId), unkind]);
  const [stop] = await sql<{ id: string }>("insert into horsegpt.travel_stops (name, state, status, created_by) values ($1, 'NM', 'listed', $2) returning id", [`Sample Stop ${tag}`, haulerId]);
  await asMember(riderId, "select horsegpt.stop_review_save($1, 2, $2)", [stop.id, fair]);

  await joinAs(c.page, "Rhea");
  for (const [path, words] of [[`/travel/haul/hauler/${haulerId}`, unkind], [`/travel/stops/${stop.id}`, fair]]) {
    await c.page.goto(path);
    await expect(c.page.getByText(words)).toBeVisible();
    await c.page.getByText("Report this review").click();
    await c.page.locator("input[name=reason]").first().check();
    await c.page.getByLabel("Note for the reviewer (optional)").fill(`Sample note ${tag}`);
    await checkA11y(c.page, "review-report");
    if (words === unkind) await shot(c.page, info, "review-report");
    await c.page.getByRole("button", { name: "Send report" }).click();
    await expect(c.page.getByText("Report sent. A person will look at this review.")).toBeVisible();
  }

  await makeAdmin(hauler.email);
  await page.goto("/travel/stops/review");
  const reported = page.getByRole("region", { name: "Reported reviews" }).getByRole("listitem");
  const bad = reported.filter({ hasText: unkind }), good = reported.filter({ hasText: fair });
  await expect(bad.getByText(`Sample note ${tag}`)).toBeVisible();
  await noSideScroll(page);
  await checkA11y(page, "reviews-reported");
  await shot(page, info, "reviews-reported");
  await bad.getByRole("button", { name: "Hide the review" }).click();
  await expect(bad).toHaveCount(0);
  await good.getByRole("button", { name: "Leave it up" }).click();
  await expect(good).toHaveCount(0);
  await c.page.goto(`/travel/haul/hauler/${haulerId}`);
  await expect(c.page.getByRole("heading", { name: "No reviews yet" })).toBeVisible();
  await c.page.goto(`/travel/stops/${stop.id}`);
  await expect(c.page.getByText(fair)).toBeVisible();
  await b.ctx.close(); await c.ctx.close();
});

test("an under 18's name stays off the board and reviews, and their hauls can't be reviewed", async ({ page, browser }, info) => {
  test.slow();
  const hauler = await joinAs(page, "Hugo"), haulerId = await userId(hauler.email);
  const b = await secondPage(browser, info);
  const parent = await joinAs(b.page, "Paula");
  const teen = await makeTeen(`Tina${hauler.first.slice(4)}`, await userId(parent.email), [haulerId]);
  const town = `Sampleburg ${Math.floor(Math.random() * 1e6)}`;
  await asMember(teen.id, "insert into horsegpt.haul_posts (created_by, kind, from_city, from_state, to_state, leave_on, notes) values ($1, 'need_ride', $2, 'WY', 'MT', $3, 'One quiet pony')", [teen.id, town, inDays(3)]);
  await asMember(teen.id, "select horsegpt.haul_review_save($1, 5, 'Sample on time')", [await doneHaul(haulerId, teen.id)]);

  const c = await secondPage(browser, info);
  await joinAs(c.page, "Stan");
  await c.page.goto("/travel/haul?from=WY&to=MT");
  await expect(c.page.getByLabel(new RegExp(`Needs a ride: ${town}`))).toBeVisible();
  await expect(c.page.getByLabel(new RegExp(`Needs a ride: ${town}`))).toContainText("Young rider T. S.");
  expect(await c.page.content()).not.toContain(teen.first);
  await shot(c.page, info, "haul-board-young-rider");
  await c.page.goto(`/travel/haul/hauler/${haulerId}`);
  await expect(c.page.getByText("Sample on time")).toBeVisible();
  await expect(c.page.getByText(/Young rider T\. S\./).first()).toBeVisible();
  expect(await c.page.content()).not.toContain(teen.first);

  // The hauler is offered no review of the teen, and no longer reads the pickup address now the haul is over.
  await page.goto("/travel/haul/requests");
  await expect(page.getByRole("heading", { name: "Finished" })).toBeVisible();
  await expect(page.getByText(/^Review /)).toHaveCount(0);
  await expect(page.getByText("Sample barn")).toHaveCount(0);
  await b.ctx.close(); await c.ctx.close();
});
