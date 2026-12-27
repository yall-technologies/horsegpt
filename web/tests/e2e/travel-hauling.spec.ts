import { test, expect } from "@playwright/test";
import { sql } from "./helpers";
import { addHorse, checkA11y, inDays, joinAs, noSideScroll, shot, userId } from "./wave6-travel-helpers";
// The hauling board from post to review: a price on the post, a request with a horse's feed, a quote, a yes, onto a trip, done, reviews.

test("ask for a space, agree a price, put it on a trip, mark it done and review each other", async ({ page, browser }, info) => {
  test.slow();
  const hauler = await joinAs(page, "Hank");
  const town = `Sampleton ${Math.floor(Math.random() * 1e6)}`;
  await page.goto("/travel/haul");
  await page.getByLabel("I have room").check();
  await page.getByLabel("From town (optional)").fill(town);
  await page.getByLabel("From state").selectOption("TX");
  await page.getByLabel("To state").selectOption("OK");
  await page.getByLabel("Leaving on").fill(inDays(1));
  await page.getByLabel("Spaces open (optional)").fill("2");
  await page.getByText("Price and trailer (optional)").click();
  await page.getByLabel("Your price (optional)").fill("150.50");
  await page.getByLabel("Price is").selectOption("per_horse");
  await page.getByLabel("Trailer (optional)").selectOption("stock");
  await page.getByRole("button", { name: "Post it" }).click();
  await expect(page.getByText(/Posted: room from Texas to Oklahoma/)).toBeVisible();
  await expect(page.getByLabel(`Has room: ${town}, TX to Oklahoma`)).toContainText("$150.50 a horse");
  await noSideScroll(page);
  await checkA11y(page, "haul-mine");

  const ctx = await browser.newContext({ ...info.project.use });
  const p2 = await ctx.newPage();
  const rider = await joinAs(p2, "Rita");
  await addHorse(rider.email, "Sample Pepper", "Pepper");
  await p2.goto("/travel/haul?from=TX&to=OK");
  const post = p2.getByLabel(`Has room: ${town}, TX to Oklahoma`);
  await expect(post).toContainText("2 spaces left");
  await post.getByRole("button", { name: "Ask for a space" }).click();
  await post.getByLabel("Pepper").check();
  await post.getByText("Feed and care for Pepper").click();
  await post.getByLabel("Feed (optional)").fill("Two flakes at night");
  await post.getByLabel("Message (optional)").fill("Ready any time after 8");
  await checkA11y(p2, "haul-ask");
  await shot(p2, info, "haul-ask");
  await post.getByRole("button", { name: "Send request" }).click();
  await expect(post.getByText(/Your request went to/)).toBeVisible();

  await page.goto("/travel");
  await page.getByRole("link", { name: "1 haul request needs your answer" }).click();
  await expect(page.getByText(/Two flakes at night/)).toBeVisible();
  await page.getByLabel("Your price").fill("140");
  await page.getByLabel("What it covers (optional)").fill("Fuel and hay");
  await checkA11y(page, "haul-requests-hauler");
  await page.getByRole("button", { name: "Send price" }).click();
  await expect(page.getByText(/Waiting for .* to agree/)).toBeVisible();

  await p2.goto("/travel/haul/requests");
  await expect(p2.getByText(/\$140\. Fuel and hay/)).toBeVisible();
  await p2.getByRole("button", { name: "Agree to this price" }).click();
  await expect(p2.getByText("Agreed", { exact: true })).toBeVisible();
  await checkA11y(p2, "haul-requests-rider");
  await shot(p2, info, "haul-requests");
  await p2.goto("/travel/haul?from=TX&to=OK");
  await expect(p2.getByLabel(`Has room: ${town}, TX to Oklahoma`)).toContainText("1 space left");

  // The hauler plans a trip and puts the haul on it: the horse and the rider come along.
  await page.goto("/travel/trips/new");
  await page.getByLabel("Trip name").fill("Sample board run");
  await page.getByLabel("Leave on").fill(inDays(1));
  await page.getByRole("button", { name: "Save trip" }).click();
  await expect(page.getByText("Trip saved.")).toBeVisible();
  await page.goto("/travel/haul/requests");
  await page.getByRole("button", { name: "Add to trip" }).click();
  await page.getByRole("link", { name: "Open the trip" }).click();
  await expect(page.getByText("Came from the hauling board.", { exact: false })).toBeVisible();
  await expect(page.getByRole("paragraph").filter({ hasText: "Two flakes at night" })).toBeVisible();

  // The haul day comes: both mark it done, then review.
  await sql("update horsegpt.haul_posts set leave_on = (now() at time zone 'America/Chicago')::date - 1 where created_by = $1", [await userId(hauler.email)]);
  for (const p of [page, p2]) {
    await p.goto("/travel/haul/requests");
    await p.getByRole("button", { name: "The haul is done" }).click();
    await expect(p.getByRole("button", { name: "The haul is done" })).toHaveCount(0);
  }
  await p2.getByText(/^Review /).click();
  await p2.getByRole("radio", { name: "5 stars" }).check();
  await p2.getByLabel("How did it go? (optional)").fill("Quiet driver, horse came off dry");
  await checkA11y(p2, "haul-review");
  await p2.getByRole("button", { name: "Post review" }).click();
  await expect(p2.getByText("You reviewed this haul.")).toBeVisible();
  await p2.getByRole("link", { name: new RegExp(hauler.first) }).click();
  await expect(p2.getByText("Quiet driver, horse came off dry")).toBeVisible();
  await expect(p2.getByText("5 out of 5 stars").first()).toBeVisible();
  await checkA11y(p2, "hauler");
  await shot(p2, info, "hauler");
  await ctx.close();
});

test("edit a post, close it, open it again; offer to haul on a ride wanted and take it back", async ({ page, browser }, info) => {
  await joinAs(page, "Edie");
  const town = `Mocktown ${Math.floor(Math.random() * 1e6)}`;
  await page.goto("/travel/haul");
  await page.getByLabel("I need a ride").check();
  await page.getByLabel("From town (optional)").fill(town);
  await page.getByLabel("From state").selectOption("NE");
  await page.getByLabel("To state").selectOption("KS");
  await page.getByLabel("Leaving on").fill(inDays(6));
  await page.getByRole("button", { name: "Post it" }).click();
  const mine = page.getByLabel(`Needs a ride: ${town}, NE to Kansas`);
  await mine.getByText("Edit post").click();
  await mine.getByLabel("Notes (optional)").fill("One quiet mare");
  await mine.getByRole("button", { name: "Save changes" }).click();
  await expect(mine.locator("p", { hasText: "One quiet mare" })).toBeVisible();
  await mine.getByRole("button", { name: "Close this post" }).click();
  await expect(mine.getByText("Closed", { exact: true })).toBeVisible();
  await mine.getByRole("button", { name: "Open it again" }).click();
  await expect(mine.getByRole("button", { name: "Close this post" })).toBeVisible();

  const ctx = await browser.newContext({ ...info.project.use });
  const p2 = await ctx.newPage();
  await joinAs(p2, "Otis");
  await p2.goto("/travel/haul?from=NE");
  const post = p2.getByLabel(`Needs a ride: ${town}, NE to Kansas`);
  await post.getByRole("button", { name: "Offer to haul" }).click();
  await post.getByLabel("Your price").fill("200");
  await post.getByRole("button", { name: "Send request" }).click();
  await expect(post.getByText(/Your offer went to/)).toBeVisible();
  await post.getByRole("link", { name: "See your requests" }).click();
  await p2.getByRole("button", { name: "Take it back" }).click();
  await expect(p2.getByRole("heading", { name: "Finished" })).toBeVisible();
  await ctx.close();
});
