import { test, expect, type BrowserContextOptions, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Money, the planning part: bills to pay (add, change, mark paid, open again, skip, remove), budgets and goals,
// bills a barn sent to the member (part paid, and an estimate to answer), and the old recurring-bills address.
test.setTimeout(150_000);
test.use({ actionTimeout: 15_000, timezoneId: "America/Chicago" });

const userId = async (email: string) => (await sql<{ id: string }>("select id from auth.users where email = $1", [email]))[0]!.id;
const day = async (add: number) => (await sql<{ d: string }>("select to_char((now() at time zone 'America/Chicago')::date + $1::int, 'YYYY-MM-DD') d", [add]))[0]!.d;
const bills = (me: string) => sql<{ status: string; amount_cents: string; due_on: string; repeats: string; expense_id: string | null }>(
  "select status, amount_cents, to_char(due_on, 'YYYY-MM-DD') due_on, repeats, expense_id from horsegpt.money_bills where created_by = $1 order by due_on", [me]);
const closeSheet = (page: Page) => page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
const twice = async (page: Page, first: RegExp, second: RegExp) => {
  await page.getByRole("button", { name: first }).first().click();
  await page.getByRole("button", { name: second }).click();
};

test("a bill to pay: add, change, mark paid, open it again, skip and remove", async ({ page }) => {
  const me = await userId(await signUpMember(page, "bills"));
  await sql("insert into horsegpt.animals (owner_id, name, barn_name, sex) values ($1, 'Sample Rowdy Lane', 'Rowdy', 'gelding')", [me]);
  const due = await day(5);
  await page.goto("/money/bills", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Bills", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Add a bill" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Who it's from").fill("Sample Hay Co");
  await sheet.getByLabel("Category").selectOption({ label: "Feed and hay" });
  await sheet.getByLabel("Amount ($)").fill("450");
  await sheet.getByLabel("Due day").fill(due);
  await sheet.getByLabel("Repeats", { exact: true }).selectOption("monthly");
  await sheet.getByLabel("Rowdy").check();
  await sheet.getByRole("button", { name: "Save bill" }).click();
  await expect(sheet.getByText("Saved the bill.")).toBeVisible();
  await closeSheet(page);
  const row = page.getByTestId("to-pay").filter({ hasText: "Sample Hay Co" });
  await expect(row).toContainText("$450.00");
  await expect(row).toContainText("Rowdy");
  await expect(page.getByRole("heading", { name: "Due soon" })).toBeVisible();
  await expect(page.getByTestId("forecast-out")).not.toHaveText("$0.00");
  expect(await bills(me)).toMatchObject([{ status: "open", amount_cents: "45000", due_on: due, repeats: "monthly" }]);
  await checkA11y(page, "money-bills");
  await page.screenshot({ path: test.info().outputPath("money-bills.png"), fullPage: true });

  await row.getByRole("button", { name: /^Change/ }).click();
  await sheet.getByLabel("Amount ($)").fill("475.50");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet.getByText("Saved the bill.")).toBeVisible();
  await closeSheet(page);
  await expect(row).toContainText("$475.50");

  await row.getByRole("button", { name: /^Mark paid/ }).click();
  await sheet.getByLabel("How you paid").selectOption("check");
  await sheet.getByRole("button", { name: "Save as paid" }).click();
  await expect.poll(async () => (await bills(me)).map((b) => b.status)).toEqual(["paid", "open"]);
  const [paid] = await bills(me);
  const [cost] = await sql<{ amount_cents: string; vendor: string; paid_how: string }>("select amount_cents, vendor, paid_how from horsegpt.expenses where id = $1", [paid!.expense_id]);
  expect(cost).toMatchObject({ amount_cents: "47550", vendor: "Sample Hay Co", paid_how: "check" });

  await page.getByText("Finished bills").click();
  await twice(page, /^Open it again/, /^Tap again to open it/);
  await expect.poll(async () => (await bills(me)).map((b) => b.status)).toEqual(["open"]);
  expect((await sql<{ n: number }>("select count(*)::int n from horsegpt.expenses where created_by = $1", [me]))[0]!.n).toBe(0);

  // wait for the screen itself, not only the saved row: the repeat it made is taken away again
  const again = page.getByRole("button", { name: /^Open it again/, includeHidden: true });
  await expect(again).toHaveCount(0);
  await expect(row).toHaveCount(1);
  await twice(page, /^Skip this one/, /^Tap again to skip/);
  await expect.poll(async () => (await bills(me)).map((b) => b.status)).toEqual(["skipped", "open"]);
  await expect(again).toHaveCount(1);
  await expect(row).toHaveCount(1);
  await row.getByRole("button", { name: /^Remove/ }).click();
  await row.getByRole("button", { name: /^Tap again to remove/ }).click();
  await expect.poll(async () => (await bills(me)).map((b) => b.status)).toEqual(["skipped"]);
});

test("budgets say when they are used up, and a goal fills as money is set aside", async ({ page }) => {
  const me = await userId(await signUpMember(page, "budgets"));
  await sql("insert into horsegpt.expenses (created_by, kind, amount_cents, spent_on) values ($1, 'feed', 60000, $2)", [me, await day(0)]);
  await page.goto("/money/budgets", { waitUntil: "networkidle" });
  const sheet = page.getByRole("dialog");
  await page.getByRole("button", { name: "Add a budget" }).click();
  await sheet.getByLabel("Most to spend ($)").fill("500");
  await sheet.getByRole("button", { name: "Save budget" }).click();
  await expect(sheet.getByText("Saved the budget.")).toBeVisible();
  await closeSheet(page);
  const budget = page.getByTestId("budget");
  await expect(budget).toContainText("Over budget");
  await expect(budget).toContainText("$600.00");

  await budget.getByRole("button", { name: /^Change/ }).click();
  await sheet.getByLabel("Most to spend ($)").fill("1000");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet.getByText("Saved the new amount.")).toBeVisible();
  await closeSheet(page);
  await expect(budget).toContainText("On track");
  expect(await sql("select amount_cents, period from horsegpt.money_budgets where created_by = $1", [me])).toMatchObject([{ amount_cents: "100000", period: "month" }]);

  await page.getByRole("button", { name: "Add a goal" }).click();
  await sheet.getByLabel("What you're saving for").fill("New trailer");
  await sheet.getByLabel("How much you need ($)").fill("1200");
  await sheet.getByLabel("Date you need it (optional)").fill(await day(200));
  await sheet.getByRole("button", { name: "Save goal" }).click();
  await expect(sheet.getByText("Saved the goal.")).toBeVisible();
  await closeSheet(page);
  const goal = page.getByTestId("goal");
  await expect(goal).toContainText("Set aside each month to make it:");

  await goal.getByRole("button", { name: /^Set aside/ }).click();
  await sheet.getByLabel("Amount ($)").fill("300");
  await sheet.getByRole("button", { name: "Save amount" }).click();
  await expect(sheet.getByText("Set aside.", { exact: true })).toBeVisible();
  await closeSheet(page);
  await expect(goal).toContainText("$300.00");
  await goal.getByRole("button", { name: /^Take back/ }).click();
  await sheet.getByLabel("Amount ($)").fill("100");
  await sheet.getByRole("button", { name: "Take it back" }).click();
  await expect(sheet.getByText("Taken back.")).toBeVisible();
  await closeSheet(page);
  await expect(goal).toContainText("$200.00");
  await checkA11y(page, "money-budgets");
  await page.screenshot({ path: test.info().outputPath("money-budgets.png"), fullPage: true });
  expect((await sql<{ n: string }>("select sum(a.amount_cents) n from horsegpt.money_goal_adds a join horsegpt.money_goals g on g.id = a.goal_id where g.created_by = $1", [me]))[0]!.n).toBe("20000");

  await twice(page, /^Mark done/, /^Tap again to mark done/);
  await expect(goal).toContainText("Done");
  await goal.getByRole("button", { name: /^Remove/ }).click();
  await goal.getByRole("button", { name: /^Tap again to remove/ }).click();
  await expect(goal).toHaveCount(0);
  await budget.getByRole("button", { name: /^Remove/ }).click();
  await budget.getByRole("button", { name: /^Tap again to remove/ }).click();
  await expect(budget).toHaveCount(0);
  expect((await sql<{ n: number }>("select (select count(*) from horsegpt.money_budgets where created_by = $1)::int + (select count(*) from horsegpt.money_goals where created_by = $1)::int n", [me]))[0]!.n).toBe(0);
});

test("bills sent to you: only what is still owed can be paid, and an estimate takes a yes, never money", async ({ page, browser }) => {
  const ctx = await browser.newContext({ ...(test.info().project.use as BrowserContextOptions), baseURL: test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000" });
  const barnOwner = await userId(await signUpMember(await ctx.newPage(), "barnowner"));
  await ctx.close();
  const me = await userId(await signUpMember(page, "boarder"));
  const [barn] = await sql<{ id: string }>("insert into horsegpt.profiles (owner_id, kind, slug, name) values ($1, 'farm', 'sample-bill-barn-' || left($2::text, 8), 'Sample Bill Barn') returning id", [barnOwner, me]);
  await sql("insert into horsegpt.barn_members (barn_id, user_id, role, accepted_at) values ($1, $2, 'client', now())", [barn!.id, me]);
  const make = async (kind: string, number: string, cents: number) => {
    const [i] = await sql<{ id: string }>("insert into horsegpt.client_invoices (barn_id, client_user_id, created_by, kind, status, number, issued_on, due_on) values ($1, $2, $3, $4, 'sent', $5, current_date, current_date + 10) returning id", [barn!.id, me, barnOwner, kind, number]);
    await sql("insert into horsegpt.invoice_lines (invoice_id, description, qty, unit_cents, source_kind) values ($1, 'Sample board', 1, $2, 'board')", [i!.id, cents]);
    return i!.id;
  };
  const invoice = await make("invoice", "S-1", 70000);
  await sql("insert into horsegpt.invoice_payments (invoice_id, amount_cents, paid_on, paid_how, created_by) values ($1, 20000, current_date, 'cash', $2)", [invoice, barnOwner]);
  const estimate = await make("estimate", "E-1", 30000);

  await page.goto("/money/bills", { waitUntil: "networkidle" });
  const bill = page.getByTestId("bill");
  await expect(bill).toContainText("Still owed");
  await expect(bill).toContainText("$500.00");
  // Card payment starts off (money_card_pay): no Pay button, and a form sent by hand opens no card page.
  await expect(bill.getByText(/Online payment isn't switched on yet/)).toBeVisible();
  await expect(bill.getByRole("button", { name: /^Pay/ })).toHaveCount(0);
  const card = page.getByTestId("estimate");
  await expect(card).toContainText("$300.00");
  await expect(card.getByRole("button", { name: /^Pay/ })).toHaveCount(0);
  await checkA11y(page, "money-bills-sent");
  await page.screenshot({ path: test.info().outputPath("money-bills-sent.png"), fullPage: true });
  await card.getByRole("button", { name: /^Yes/ }).click();
  await card.getByRole("button", { name: /^Tap again to say yes/ }).click();
  await expect(card).toContainText("You said yes.");
  expect(await sql("select answer, status from horsegpt.client_invoices where id = $1", [estimate])).toMatchObject([{ answer: "yes", status: "sent" }]);
});

test("the old recurring bills address opens Bills", async ({ page }) => {
  await signUpMember(page, "recurring");
  await page.goto("/money/recurring");
  await expect(page).toHaveURL(/\/money\/bills$/);
  await expect(page.getByRole("heading", { name: "Bills", level: 1 })).toBeVisible();
});
