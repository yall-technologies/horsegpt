// The people side of a barn: a boarder asks and pays, a barn hand does chores, trades shifts and clocks in on the tablet,
// a TV shows the board, and kids' chores earn fun points.
import { BOARDER, checkA11y, expect, fillForm, fitsScreen, HAND, sql, test, windowFor } from "./kit";

const NEXT_WEEK_MS = 7 * 86_400_000;
test.describe.configure({ mode: "serial" });
test.use({ file: "people" });

test("a boarder asks, the barn says yes with a price, the chore gets done and the price lands on a bill", async ({ browser, owner, ranch }, info) => {
  const boarder = await windowFor(browser, BOARDER, ranch.barn, info.project.use);
  await boarder.goto("/barn/requests");
  await fillForm(boarder, "Ask for something", { "For which horse": "Clover", "Tell them more": "Blanket on tonight" }, "Send it", "Sent. The barn will answer here.");
  await owner.goto("/barn/requests");
  await expect(owner.getByText("Blanket on tonight")).toBeVisible();
  await owner.getByRole("button", { name: /^Say yes: / }).click();
  await owner.getByRole("dialog").getByLabel("Price").fill("15");
  await owner.getByRole("dialog").getByRole("button", { name: "Say yes" }).click();
  await expect(owner.getByText("Answered").first()).toBeVisible();
  await owner.goto("/barn/whiteboard");
  await owner.getByRole("button", { name: /^Done: / }).first().click();
  await expect(owner.getByRole("button", { name: /^Not done after all/ }).first()).toBeVisible();
  await owner.goto("/barn/charges");
  await expect(owner.getByText("$15.00").first()).toBeVisible();
  await owner.getByRole("button", { name: /^Bill / }).click();
  await owner.getByRole("dialog").getByRole("button", { name: "Make the bill" }).click();
  await expect(owner.getByText("No extras waiting")).toBeVisible();
  const [bill] = await sql<{ n: number }>("select count(*)::int n from horsegpt.client_invoices where barn_id = $1", [ranch.barn]);
  expect(bill!.n).toBe(1);
  await boarder.goto("/barn/repairs");
  await expect(boarder.getByText("Only the barn's team can open this.")).toBeVisible();
  await boarder.context().close();
});

test("the owner puts a price on a chore, changes it, and a barn hand never sees it", async ({ browser, owner, ranch }, info) => {
  await sql("insert into horsegpt.calendar_events (barn_id, area_code, kind, title, starts_at, tz, visibility, created_by, assignees) values ($1, 'barn', 'chore', 'Pull a mane', now() + interval '1 day', 'America/Chicago', 'shared', $2, array[$3::uuid])", [ranch.barn, ranch.owner, ranch.hand]);
  const open = "Place, count and photo: Pull a mane";
  for (const [price, shown] of [["15", "$15.00 to"], ["20", "$20.00 to"]] as const) {
    await owner.goto("/barn/team?tab=chores");
    await owner.getByRole("button", { name: open }).first().click();
    const sheet = owner.getByRole("dialog");
    await sheet.getByLabel("Charge a client for it").selectOption({ index: 1 });
    await sheet.getByLabel("How much").fill(price);
    await sheet.getByRole("button", { name: "Save", exact: true }).click();
    await expect(owner.getByText(shown).first()).toBeVisible();
  }
  const [chore] = await sql<{ cents: number }>("select d.charge_cents::int cents from horsegpt.chore_details d where d.barn_id = $1 and d.client_user_id = $2 and d.charge_cents = 2000", [ranch.barn, ranch.boarder]);
  expect(chore!.cents).toBe(2000);
  const hand = await windowFor(browser, HAND, ranch.barn, info.project.use);
  await hand.goto("/barn/team?tab=chores");
  await expect(hand.getByText("Pull a mane").first()).toBeVisible();
  await expect(hand.getByText("$20.00")).toHaveCount(0);
  await hand.context().close();
});

test("a boarder books the arena and nobody can book over it", async ({ owner: page, ranch }) => {
  await sql("insert into horsegpt.barn_places (barn_id, created_by, kind, kind_key, name, bookable) values ($1, $2, 'arena', 'arena', 'Big arena', true)", [ranch.barn, ranch.owner]);
  await page.goto("/barn/bookings");
  const day = new Date(Date.now() + 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
  const slot = { Where: "Big arena", From: `${day}T09:00`, Until: `${day}T10:00` };
  await fillForm(page, "Book a time", slot, "Book it", "Booked.");
  await page.goto("/barn/bookings");
  await page.getByRole("button", { name: "Book a time" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Where").selectOption({ label: "Big arena" });
  await sheet.getByLabel("From").fill(`${day}T09:30`);
  await sheet.getByLabel("Until").fill(`${day}T10:30`);
  await sheet.getByRole("button", { name: "Book it" }).click();
  await expect(sheet.getByText("Somebody already has it then. Pick another time.")).toBeVisible();
});

test("a barn hand makes a PIN and clocks in and out on the shared tablet", async ({ browser, owner, ranch }, info) => {
  const hand = await windowFor(browser, HAND, ranch.barn, info.project.use);
  await hand.goto("/barn/settings");
  await fillForm(hand, "Make your PIN", { "4 to 8 numbers": "2468" }, "Save PIN", "PIN saved.");
  await owner.goto("/barn/tablet");
  await owner.getByRole("link", { name: "Open the clock-in screen" }).click();
  const press = async (pin: string) => { for (const n of pin) await owner.getByRole("button", { name: n, exact: true }).click(); await owner.getByRole("button", { name: "OK" }).click(); };
  await press("1357");
  await expect(owner.getByText("That PIN isn't right. Try again.")).toBeVisible();
  await press("2468");
  await expect(owner.getByText(/Jamie/).first()).toBeVisible();
  expect((await sql("select 1 from horsegpt.time_entries where barn_id = $1 and user_id = $2 and clock_out is null", [ranch.barn, ranch.hand])).length).toBe(1);
  await checkA11y(owner, "barn tablet");
  await hand.context().close();
});

test("a TV shows its letters, gets connected from a phone, and stops when it is taken off", async ({ browser, owner, ranch }) => {
  await sql("with p as (insert into horsegpt.feed_plans (animal_id, created_by, feeding_time) select id, $2, 'morning' from horsegpt.animals where farm_id = $1 and barn_name = 'Pepper' returning id) insert into horsegpt.feed_items (plan_id, created_by, kind, product, amount, amount_to, unit) select id, $2, 'grain', 'Oats', 1, 2, 'scoops' from p", [ranch.barn, ranch.owner]);
  const tv = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  await tv.goto("/tv");
  const code = tv.getByTestId("tv-code");
  await expect(code).toHaveText(/^[A-Z0-9 ]{6,}$/);
  const letters = (await code.innerText()).replace(/\s/g, "");
  await owner.goto("/barn/settings");
  await fillForm(owner, "Connect a TV", { "The 6 letters on the TV": letters, "Name this TV": "Feed room" }, "Connect it", "Connected. The board is on the TV now.");
  await expect(tv.getByText("1 to 2 scoops Oats")).toBeVisible({ timeout: 15_000 });
  await checkA11y(tv, "barn TV");
  await owner.goto("/barn/settings");
  await owner.getByRole("button", { name: /^Disconnect/ }).click();
  await owner.getByRole("button", { name: "Tap again to disconnect" }).click();
  await tv.reload();
  await expect(tv.getByTestId("tv-code")).toBeVisible();
  await tv.context().close();
});

test("a barn hand takes an open shift, can't make it, and hands it over once a manager says yes", async ({ browser, owner, ranch }, info) => {
  const week = `/barn/team?tab=shifts&week=${new Date(Date.now() + NEXT_WEEK_MS).toLocaleDateString("en-CA", { timeZone: "America/Chicago" })}`;
  await owner.goto(week);
  await fillForm(owner, "Save a shift", { Name: "Night crew", Starts: "18:00", Ends: "20:00" }, "Save", "Usual shift saved.");
  await owner.getByRole("button", { name: /^Fill this week/ }).click();
  await expect(owner.getByText("Added 7 open shifts. People can take them now.")).toBeVisible();
  const hand = await windowFor(browser, HAND, ranch.barn, info.project.use);
  await hand.goto(week);
  await hand.getByRole("button", { name: /^Take it: / }).first().click();
  const mine = hand.getByRole("region", { name: "Your shifts" });
  await expect(mine).toContainText("Night crew");
  await mine.getByRole("button").first().click();
  await hand.getByRole("dialog").getByRole("button", { name: "Ask the team" }).click();
  await expect(hand.getByRole("region", { name: "Swaps" })).toBeVisible();
  await fitsScreen(hand);
  await checkA11y(hand, "shifts");
  await owner.goto(week);
  const swaps = owner.getByRole("region", { name: "Swaps" });
  const take = swaps.getByRole("button", { name: /^I can take it: / }), yes = swaps.getByRole("button", { name: /^Say yes: / });
  // On a slow machine the first press can land before the page is ready for it.
  await expect(async () => { if (await take.isVisible()) await take.click(); await expect(yes).toBeVisible({ timeout: 4000 }); }).toPass();
  await yes.click();
  await expect(owner.getByRole("region", { name: "Your shifts" })).toContainText("Night crew");
  await hand.reload();
  await expect(hand.getByRole("region", { name: "Your shifts" })).toHaveCount(0);
  await hand.context().close();
});

test("a chore for kids gives fun points", async ({ owner: page, ranch }) => {
  const [chore] = await sql<{ id: string }>("insert into horsegpt.calendar_events (barn_id, area_code, kind, title, starts_at, tz, visibility, created_by, assignees) values ($1, 'barn', 'chore', 'Fill the small trough', date_trunc('day', now() at time zone 'America/Chicago') at time zone 'America/Chicago' + interval '15 hours', 'America/Chicago', 'shared', $2, array[$2]::uuid[]) returning id", [ranch.barn, ranch.owner]);
  await sql("insert into horsegpt.chore_details (barn_id, event_id, for_kids, points) values ($1, $2, true, 5)", [ranch.barn, chore!.id]);
  await page.goto("/barn/kids");
  await page.getByRole("button", { name: "Done: Fill the small trough" }).click();
  await expect(page.getByText(/5 points/).first()).toBeVisible();
  await checkA11y(page, "kids' chores");
});
