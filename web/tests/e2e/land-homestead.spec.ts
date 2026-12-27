import { expect, test } from "@playwright/test";
import { checkA11y, pageAlert, sql } from "./helpers";
import { dayFrom, fits, landMember, open, removeTwice, shot, unfold } from "./land-helpers";

// Homestead from an empty start: a household with lists, meals, chores that pay, dates, bills and rides, then the same house seen by another adult and a teen.
test.setTimeout(300_000);
const giveHandle = async (id: string, tag: string) => {
  const handle = `${tag}${Date.now().toString(36)}`;
  await sql("delete from horsegpt.handles where target_id = $1", [id]);
  await sql("insert into horsegpt.handles (handle, target_kind, target_id, owner_id) values ($1, 'member', $2, $2)", [handle, id]);
  return handle;
};
const houseFor = async (owner: string, name: string) => (await sql<{ id: string }>("insert into horsegpt.homestead_places (owner_id, place_label) values ($1, $2) returning id", [owner, name]))[0].id;
const joined = (place: string, owner: string, user: string, name: string, role: string) =>
  sql("insert into horsegpt.homestead_people (owner_id, place_id, user_id, name, role) values ($1, $2, $3, $4, $5)", [owner, place, user, name, role]);

test("a household starts, shops, plans meals, pays a chore, and keeps its dates and rides", async ({ browser }) => {
  const { page } = await landMember(browser, "home");
  await open(page, "/homestead");
  await expect(page.getByRole("heading", { name: "Start your household" })).toBeVisible();
  await fits(page);
  await shot(page, "home-empty");
  await page.getByLabel("What to call it").fill("Sample House");
  await page.getByRole("button", { name: "Start it" }).click();
  await expect(page.getByRole("heading", { name: "Sample House", level: 1 })).toBeVisible();
  await expect(page.getByText("No chores are waiting.")).toBeVisible();

  // A child with no account.
  await open(page, "/homestead/people");
  await expect(page.getByText("Runs this household")).toBeVisible();
  let form = await unfold(page, "Add someone");
  await form.getByLabel("Name", { exact: true }).fill("Sample Tot");
  await form.getByLabel("Adult or child").selectOption("kid");
  await form.getByRole("button", { name: "Add them" }).click();
  const people = page.getByRole("list", { name: "People in this household" }).getByRole("listitem");
  await expect(people).toHaveCount(2);
  await checkA11y(page, "home-people");
  await fits(page);
  await shot(page, "home-people");

  // A meal, and what it needs goes on the shopping list in store order.
  await open(page, "/homestead/lists");
  form = await unfold(page, "Start a list");
  await form.getByRole("button", { name: "Start the list" }).click();
  const list = page.getByRole("region", { name: "Shopping" });
  await expect(list).toContainText("Nothing on it yet.");
  await open(page, "/homestead/meals");
  form = await unfold(page, "Add a meal");
  await form.getByLabel("What you're having").fill("Sample chili");
  await form.getByLabel("What it needs").fill("Beans\nGround beef");
  await form.getByRole("button", { name: "Add the meal" }).click();
  const meal = page.getByRole("listitem").filter({ hasText: "Sample chili" });
  await expect(meal).toContainText("Ground beef");
  form = await unfold(page, "Put what it needs on a list", meal);
  await form.getByRole("button", { name: "Put it on" }).click();
  await expect(meal.getByText("It's on the list.")).toBeVisible();
  await checkA11y(page, "home-meals");
  await fits(page);
  await shot(page, "home-meals");
  await open(page, "/homestead/lists");
  form = await unfold(page, "Add to this list", list);
  await form.getByLabel("What to add").fill("Apples");
  await form.getByLabel("Aisle").selectOption("Produce");
  await form.getByRole("button", { name: "Put it on" }).click();
  await expect(list.getByRole("checkbox")).toHaveCount(3);
  await expect(list.getByRole("checkbox").first()).toContainText("Apples");
  await list.getByRole("checkbox", { name: /Beans/ }).click();
  await expect(list.locator("summary", { hasText: "Ticked off (1)" })).toBeVisible();
  await checkA11y(page, "home-lists");
  await fits(page);
  await shot(page, "home-lists");

  // A chore that pays: done, checked, written down, and round again in a week.
  await open(page, "/homestead/chores");
  form = await unfold(page, "Add a chore");
  await form.getByLabel("What needs doing").fill("Sample feed the hens");
  await form.getByLabel("Allowance for it").fill("5");
  await form.getByRole("button", { name: "Add the chore" }).click();
  await expect(pageAlert(page)).toContainText("Pick who does it");
  await form.getByLabel("What needs doing").fill("Sample feed the hens");
  await form.getByLabel("Allowance for it").fill("5");
  await form.getByLabel("Who does it").selectOption({ label: "Sample Tot" });
  await form.getByLabel("Again every so many days").fill("7");
  await form.getByRole("button", { name: "Add the chore" }).click();
  const todo = page.getByRole("region", { name: "To do", exact: true }).getByRole("listitem");
  await expect(todo).toContainText("Today");
  await open(page, "/homestead");
  await expect(page.getByRole("region", { name: "On the table today" })).toContainText("Sample chili");
  await page.getByRole("region", { name: "Chores to do now" }).getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Looks good, pay it" }).click();
  await expect(page.getByText("No chores are waiting.")).toBeVisible();
  await open(page, "/homestead/chores");
  await expect(todo).toContainText("In 7 days");
  const money = page.getByRole("region", { name: "Allowance" });
  await expect(money).toContainText("has $5");
  form = await unfold(page, "Pay out or add", money);
  await form.getByLabel("How much").fill("2");
  await form.getByRole("button", { name: "Write it down" }).click();
  await expect(money).toContainText("has $3");
  await checkA11y(page, "home-chores");
  await fits(page);
  await shot(page, "home-chores");

  // A bill that comes round, a birthday from the year someone was born, and a ride.
  await open(page, "/homestead/dates");
  const dates = page.getByRole("region", { name: "Dates and bills" });
  form = await unfold(page, "Add a date or a bill");
  await form.getByLabel("Kind").selectOption("bill");
  await form.getByLabel("What it is").fill("Sample power bill");
  await form.getByLabel("Day", { exact: true }).fill(dayFrom(3));
  await form.getByLabel("How often").selectOption("week");
  await form.getByLabel("How much").fill("120");
  await form.getByRole("button", { name: "Add the date" }).click();
  const bill = dates.getByRole("listitem").filter({ hasText: "Sample power bill" });
  await expect(bill).toContainText("$120");
  form = await unfold(page, "Add a ride");
  await form.getByLabel("Who needs the ride").selectOption({ label: "Sample Tot" });
  await form.getByLabel("What it's for").fill("Sample school run");
  await form.getByLabel("Pick up place").fill("Sample north gate");
  await form.getByRole("button", { name: "Add the ride" }).click();
  await expect(page.getByRole("region", { name: "Rides and pickups" })).toContainText("Sample north gate");
  await checkA11y(page, "home-dates");
  await fits(page);
  await shot(page, "home-dates");
  await open(page, "/homestead");
  await expect(page.getByRole("region", { name: "Coming up" })).toContainText("Sample school run");
  await checkA11y(page, "home-week");
  await fits(page);
  await shot(page, "home-week");
  await page.getByRole("button", { name: "It's paid" }).click();
  await expect(page.getByRole("region", { name: "Coming up" }).getByRole("listitem").filter({ hasText: "Sample power bill" })).toContainText("In 10 days");

  // Deleting the household leaves nothing.
  await open(page, "/homestead/people");
  await unfold(page, "Change this household");
  await removeTwice(page, "Delete the household and everything in it", "Tap again to delete it all");
  await expect(page.getByRole("heading", { name: "Start your household" })).toBeVisible();
});

test("another adult says yes and drives without the place or time; a teen sees chores and dates, never bills", async ({ browser }) => {
  const owner = await landMember(browser, "homeown"), adult = await landMember(browser, "homeadult"), teen = await landMember(browser, "hometeen");
  const handle = await giveHandle(adult.id, "ad"), place = await houseFor(owner.id, "Sample House");
  await joined(place, owner.id, teen.id, "Sample Teen", "kid");
  await sql("insert into horsegpt.homestead_dates (owner_id, place_id, kind, title, due_on) values ($1, $2, 'bill', 'Sample power bill', current_date + 2), ($1, $2, 'school', 'Sample school play', current_date + 2)", [owner.id, place]);
  await open(owner.page, "/homestead/people");
  const form = await unfold(owner.page, "Add someone");
  await form.getByLabel("Name", { exact: true }).fill("Sample Aunt");
  await form.getByLabel("Their @name on HorseGPT").fill(`@${handle}`);
  await form.getByRole("button", { name: "Add them" }).click();
  await expect(owner.page.getByText("Asked, no answer yet")).toBeVisible();

  await open(adult.page, "/homestead");
  await expect(adult.page.getByText("asked you to join their household.")).toBeVisible();
  await expect(adult.page.getByText("Sample power bill")).toHaveCount(0);
  await shot(adult.page, "home-asked");
  await adult.page.getByRole("button", { name: "Yes, join" }).click();
  await expect(adult.page.getByRole("heading", { name: "Sample House", level: 1 })).toBeVisible();
  await expect(adult.page.getByText("Sample power bill")).toBeVisible();

  await sql(`insert into horsegpt.homestead_rides (owner_id, place_id, rider_id, driver_id, title, on_date, pick_up_time, pick_up_place)
    select $1, $2, t.id, a.id, 'Sample practice', current_date + 2, '3:15', 'Sample south gate' from horsegpt.homestead_people t, horsegpt.homestead_people a where t.place_id = $2 and t.user_id = $3 and a.place_id = $2 and a.user_id = $4`, [owner.id, place, teen.id, adult.id]);
  // An account's age can't be edited, so the test writes it past the guard.
  await sql(`begin; set local session_replication_role = replica; update horsegpt.accounts set is_18_plus = false, age_group = '13_17', adult_on = current_date + 900 where user_id = '${teen.id}'; commit`);
  await open(adult.page, "/homestead/dates");
  await expect(adult.page.getByText("You're driving")).toBeVisible();
  await expect(adult.page.getByText("Ask for the place and time:")).toBeVisible();
  await expect(adult.page.getByText("Sample south gate")).toHaveCount(0);
  await fits(adult.page);
  await shot(adult.page, "home-driver");

  await open(teen.page, "/homestead/dates");
  await expect(teen.page.getByText("Sample south gate")).toBeVisible();
  await expect(teen.page.getByText("Sample school play")).toBeVisible();
  await expect(teen.page.getByText("Sample power bill")).toHaveCount(0);
  await expect(teen.page.locator("summary", { hasText: "Add a ride" })).toHaveCount(0);
  await fits(teen.page);
  await shot(teen.page, "home-teen");

  await open(adult.page, "/homestead/people");
  await removeTwice(adult.page, "Leave this household", "Tap again to leave");
  await expect(adult.page.getByRole("heading", { name: "Start your household" })).toBeVisible();
});

test("Homestead reads in Spanish", async ({ browser }) => {
  const { page, id } = await landMember(browser, "homees"), place = await houseFor(id, "Casa de prueba");
  await sql("insert into horsegpt.homestead_dates (owner_id, place_id, kind, title, due_on, repeats) values ($1, $2, 'bill', 'Luz de prueba', current_date + 2, 'month')", [id, place]);
  await page.context().addCookies([{ name: "hg_lang", value: "es", url: new URL(page.url()).origin }]);
  await open(page, "/homestead/dates");
  await expect(page.getByRole("heading", { name: "Fechas y cuentas" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ya está pagada" })).toBeVisible();
  await fits(page);
  await shot(page, "home-dates-es");
  await open(page, "/homestead/chores");
  await expect(page.getByText("Todavía no hay tareas.")).toBeVisible();
  await unfold(page, "Añadir una tarea");
  await fits(page);
  await shot(page, "home-chores-es");
});

test("Homestead can be switched off, and the words say so", async ({ browser }) => {
  const { page } = await landMember(browser, "homeoff");
  const flag = (on: boolean) => sql("update horsegpt.feature_flags set enabled = $1 where key = 'app_homestead'", [on]);
  try {
    await flag(false);
    await expect(async () => { await open(page, "/homestead"); await expect(page.getByText("Homestead is off right now")).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 60_000 });
  } finally { await flag(true); }
});
