import { expect, test } from "@playwright/test";
import { sql } from "./helpers";
import { looksRight, inDays, newMember, newPro, type Pro } from "./directory-seed";

// Booking a pro who says yes to everything: rules, address, moving it, days off, a full day, a pack, and what happened after.
test.describe.configure({ mode: "serial" });
let pro: Pro, client: Awaited<ReturnType<typeof newMember>>, offer: string;
const EVERY_DAY = JSON.stringify(Array.from({ length: 7 }, (_, dow) => ({ dow, start: "08:00", end: "17:00" })));

test.beforeAll(async ({ browser }) => {
  test.setTimeout(90_000);
  [pro, client] = [await newPro(browser, "bookpro"), await newMember(browser, "booker")];
  offer = (await sql<{ id: string }>(`insert into horsegpt.booking_offers (owner_id, kind, title, minutes, capacity, price_cents, open_times, tz) values ($1, 'service', 'Trim and check', 60, 1, 5000, $2, 'America/Denver') returning id`, [pro.userId, EVERY_DAY]))[0].id;
});

test("the pro sets the rules, a day off and the page it shows on", async () => {
  const p = pro.page;
  await p.goto("/book/manage");
  await looksRight(p, "manage");
  const mine = p.getByRole("region", { name: "Trim and check" });
  await mine.getByText("Booking rules").click();
  await mine.getByLabel("Shows on this page").selectOption({ label: pro.name });
  await mine.getByLabel("Say yes to every booking").check();
  await mine.getByLabel("Ask for the address").check();
  await mine.getByLabel("Minutes between bookings").fill("30");
  await mine.getByLabel("Hours before to cancel or move").fill("12");
  await mine.getByRole("button", { name: "Save rules" }).click();
  await expect(mine.getByText("Rules saved.", { exact: false })).toBeVisible();
  await p.getByText("Days off", { exact: true }).click();
  await p.getByLabel("First day").fill(inDays(5));
  await p.getByLabel("Why", { exact: false }).fill("Family trip");
  await p.getByRole("button", { name: "Take these days off" }).click();
  await expect(p.getByText("Family trip")).toBeVisible();
});

test("a member books at once, moves it, and waits for a day that's off", async () => {
  test.setTimeout(60_000);
  const c = client.page;
  await c.goto(`/profiles/${pro.slug}`);
  await c.getByRole("link", { name: "Book Trim and check" }).click();
  await expect(c.getByText("Booked as soon as you pick a time.")).toBeVisible();
  await looksRight(c, "book");
  await c.getByRole("group", { name: "Days" }).getByRole("button").nth(2).click();
  await c.getByRole("group", { name: "Times" }).getByRole("button").first().click();
  await c.getByLabel("Which horse").selectOption({ label: client.horse });
  await c.getByLabel("Address they should come to").fill("1 Sample Lane, Sampleton");
  await c.getByRole("button", { name: "Book this time" }).click();
  await expect(c.getByRole("heading", { name: "You're booked" })).toBeVisible();

  await c.goto("/book");
  const mine = c.getByRole("list", { name: "Your bookings" });
  await expect(mine.getByText("They come to 1 Sample Lane, Sampleton")).toBeVisible();
  await looksRight(c, "my-bookings");
  await mine.getByRole("link", { name: "Move it" }).click();
  await expect(c.getByRole("heading", { name: "Move: Trim and check" })).toBeVisible();
  await c.getByRole("group", { name: "Days" }).getByRole("button").nth(3).click();
  await c.getByRole("group", { name: "Times" }).getByRole("button").nth(1).click();
  await c.getByRole("button", { name: "Move it to this time" }).click();
  await expect(c.getByRole("heading", { name: "Moved" })).toBeVisible();

  await c.goto(`/book/${offer}`);
  await c.getByText("Waiting for a full day?").click();
  await c.getByLabel("Which day").fill(inDays(5));
  await c.getByRole("button", { name: "Tell me if a time opens" }).click();
  await expect(c.getByRole("list", { name: "Days I'm waiting for" })).toBeVisible();
  await pro.page.goto("/book/manage");
  await pro.page.getByText("Days off (1)").click();
  await pro.page.getByRole("button", { name: /^Open again/ }).click();
  await expect(pro.page.getByText("Family trip")).toBeHidden();
});

test("the pro gives a pack, marks it done, and the member books again with the pack", async () => {
  test.setTimeout(60_000);
  const p = pro.page, c = client.page;
  // The booking's time passes (nobody waits three days in a test).
  await sql(`update horsegpt.offer_bookings set starts_at = now() - interval '3 hours', ends_at = now() - interval '2 hours' where offer_id = $1`, [offer]);
  await p.goto("/book/manage");
  const mine = p.getByRole("region", { name: "Trim and check" });
  await expect(mine.getByRole("link", { name: "1 Sample Lane, Sampleton" })).toBeVisible();
  await mine.getByRole("button", { name: "It's done" }).click();
  await expect(mine.getByText("Done", { exact: true })).toBeVisible();
  await mine.getByText("Packs", { exact: true }).click();
  await mine.getByLabel("How many visits").fill("5");
  await mine.getByRole("button", { name: "Give the pack" }).click();
  await expect(mine.getByText("5 of 5 left")).toBeVisible();

  await c.goto("/book");
  const past = c.getByRole("list", { name: "Past bookings" });
  await expect(past.getByRole("link", { name: "Leave a review" })).toBeVisible();
  await past.getByRole("link", { name: "Book again" }).click();
  await expect(c.getByText("This uses 1 of the 5 visits left in your pack.")).toBeVisible();
  await c.getByRole("group", { name: "Times" }).getByRole("button").first().click();
  await c.getByRole("button", { name: "Book this time" }).click();
  await expect(c.getByLabel("Address they should come to")).toBeFocused();
  await c.getByLabel("Address they should come to").fill("1 Sample Lane, Sampleton");
  await c.getByRole("button", { name: "Book this time" }).click();
  await expect(c.getByRole("heading", { name: "You're booked" })).toBeVisible();
  await p.goto(`/directory/pro/${pro.pageId}/clients`);
  await expect(p.getByRole("link", { name: /Casey/ }).first()).toBeVisible();
});
