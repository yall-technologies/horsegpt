import { test, expect, type BrowserContextOptions, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Money: reports, taxes, mileage, who can look, closing a month, own and owe, the lender packet and the More page.
test.setTimeout(120_000);
test.use({ actionTimeout: 15_000 });

type One = { id: string };
const userId = async (email: string) => (await sql<One>("select id from auth.users where email = $1", [email]))[0].id;
const shot = async (page: Page, name: string) => {
  await checkA11y(page, name);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
};

async function seedBooks(owner: string) {
  const [horse] = await sql<One>("insert into horsegpt.animals (owner_id, name, barn_name) values ($1, 'Sample Rowdy Lane', 'Rowdy') returning id", [owner]);
  await sql(`insert into horsegpt.expenses (created_by, animal_id, kind, category_id, amount_cents, spent_on, vendor)
    select $1, $2, 'vet', c.id, 12050, current_date - 1, 'Sample Clinic' from horsegpt.barnledger_categories c where c.category_key = 'vet' and c.owner_id is null`, [owner, horse.id]);
  await sql(`insert into horsegpt.barnledger_entries (owner_id, horse_uuid, category_key, amount_cents, occurred_on, payer) values ($1, $2, 'board', 50000, current_date - 1, 'Sample Client')`, [owner, horse.id]);
  return horse.id;
}

test("reports and the year for taxes add up the books", async ({ page }) => {
  const me = await userId(await signUpMember(page, "mrep"));
  await seedBooks(me);
  const [crew] = await sql<One>("insert into horsegpt.money_crew (created_by, name, worker_type) values ($1, 'Sample Hand', 'contractor') returning id", [me]);
  await sql(`insert into horsegpt.crewpay_runs (owner_id, worker_id, crew_id, amount_cents, status, paid_on) values ($1, $2, $2, 250000, 'paid', current_date - 1)`, [me, crew.id]);
  const [{ year }] = await sql<{ year: string }>("select to_char(current_date - 1, 'YYYY') as year");

  await page.goto("/money/reports?range=90", { waitUntil: "networkidle" });
  // the open section's tab is in sight, also on a phone where the row is wider than the screen
  await expect(page.getByRole("navigation", { name: "Money" }).getByRole("link", { name: "Reports" })).toBeInViewport({ ratio: 0.9 });
  await expect(page.getByTestId("total-in")).toHaveText("$500.00");
  await expect(page.getByTestId("total-out")).toHaveText("$120.50");
  await expect(page.getByTestId("total-left")).toHaveText("$379.50");
  await expect(page.getByText("Rowdy", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Print" })).toBeVisible();
  await shot(page, "money-reports");
  await page.getByLabel("From", { exact: true }).fill("2001-01-01");
  await page.getByLabel("To", { exact: true }).fill("2001-02-01");
  await page.getByRole("button", { name: "Show these dates" }).click();
  await expect(page).toHaveURL(/range=own&from=2001-01-01/);
  await expect(page.getByRole("heading", { name: "Nothing in these dates" })).toBeVisible();

  await page.goto(`/money/year-end?year=${year}`, { waitUntil: "networkidle" });
  const costs = page.getByRole("region", { name: "Schedule F expenses", exact: true });
  await expect(costs.getByRole("row", { name: /31 Veterinary.*\$120\.50/ })).toBeVisible();
  await expect(page.getByText(/^Not tax advice/).first()).toBeVisible();
  await expect(page.getByText(/May need a 1099-NEC/)).toBeVisible();
  const file = page.getByRole("link", { name: "Schedule F file" });
  await expect(file).toHaveAttribute("href", `/money/export?layout=schedulef&from=${year}-01-01&to=${year}-12-31`);
  await shot(page, "money-taxes");
});

test("a trip takes the rate of its own day, is saved, and comes off with a second tap", async ({ page }) => {
  const me = await userId(await signUpMember(page, "mmile"));
  await page.goto("/money/mileage", { waitUntil: "networkidle" });
  const rate = page.getByLabel("Cents a mile");
  await page.getByLabel("Day", { exact: true }).fill("2026-06-30");
  await expect(rate).toHaveValue("72.5");
  await page.getByLabel("Day", { exact: true }).fill("2026-07-01");
  await expect(rate).toHaveValue("76");
  await page.getByLabel("Miles driven").fill("100");
  await page.getByLabel("Where to").fill("Sample show");
  await page.getByRole("button", { name: "Save trip" }).click();
  await expect(page.getByText(/Saved the trip: \$76\.00/)).toBeVisible();
  const trips = () => sql<{ amount_cents: string; spent_on: string; category_key: string }>(
    `select e.amount_cents, e.spent_on::text, c.category_key from horsegpt.expenses e join horsegpt.barnledger_categories c on c.id = e.category_id where e.created_by = $1`, [me]);
  expect(await trips()).toEqual([{ amount_cents: "7600", spent_on: "2026-07-01", category_key: "mileage" }]);
  await expect(page.getByText("100 miles at 76 cents")).toBeVisible();
  await shot(page, "money-mileage");
  await page.getByRole("button", { name: /^Remove: trip on/ }).click();
  await page.getByRole("button", { name: /^Tap again to remove/ }).click();
  await expect.poll(async () => (await trips()).length).toBe(0);
});

test("a link lets someone look, only after they press the button, and either side can stop", async ({ page, browser }) => {
  const me = await userId(await signUpMember(page, "mown"));
  await seedBooks(me);
  await page.goto("/money/share", { waitUntil: "networkidle" });
  await page.getByLabel("Their name").fill("Sample Accountant");
  await page.getByLabel("They are your").selectOption("accountant");
  await page.getByRole("button", { name: "Make a link" }).click();
  const link = (await page.getByTestId("view-link").innerText()).trim();
  expect(link).toContain("/money/share?code=");
  await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible();
  await shot(page, "money-share-owner");

  const ctx = await browser.newContext({ ...(test.info().project.use as BrowserContextOptions), baseURL: test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000" });
  const other = await ctx.newPage();
  const them = await userId(await signUpMember(other, "mlook"));
  await other.goto(link, { waitUntil: "networkidle" });
  const rows = () => sql<{ viewer_id: string | null; ended: boolean }>("select viewer_id, ended_at is not null as ended from horsegpt.money_viewers where created_by = $1", [me]);
  await expect(other.getByRole("button", { name: "Open these books" })).toBeVisible();
  expect(await rows()).toEqual([{ viewer_id: null, ended: false }]);
  await shot(other, "money-share-accept");
  await other.getByRole("button", { name: "Open these books" }).click();
  await expect(other).toHaveURL(/\/money\?book=s-/);
  expect(await rows()).toEqual([{ viewer_id: them, ended: false }]);
  await other.goto("/money/share", { waitUntil: "networkidle" });
  await other.getByRole("button", { name: /^Stop looking/ }).click();
  await other.getByRole("button", { name: /^Tap again to stop/ }).click();
  await expect.poll(async () => (await rows())[0].ended).toBe(true);
  await ctx.close();
});

test("closing through a day locks it, and a second tap opens it again", async ({ page }) => {
  const me = await userId(await signUpMember(page, "mclose"));
  await page.goto("/money/close", { waitUntil: "networkidle" });
  await page.getByLabel("Close through", { exact: true }).fill("2026-01-31");
  await page.getByRole("button", { name: "Close the books" }).click();
  const locks = () => sql<{ through_on: string }>("select through_on::text from horsegpt.money_locks where created_by = $1", [me]);
  await expect.poll(locks).toEqual([{ through_on: "2026-01-31" }]);
  await expect(page.getByTestId("closed-through")).toContainText("Closed through");
  await shot(page, "money-close");
  await page.getByRole("button", { name: /^Open again/ }).click();
  await page.getByRole("button", { name: /^Tap again to open/ }).click();
  await expect.poll(locks).toEqual([]);
  await expect(page.getByTestId("closed-through")).toHaveText("Nothing is closed");
});

test("own and owe: add, change, remove, and the lender packet", async ({ page }) => {
  const me = await userId(await signUpMember(page, "mworth"));
  await seedBooks(me);
  const rows = () => sql<{ side: string; name: string; value_cents: string }>("select side, name, value_cents from horsegpt.money_assets where created_by = $1 order by side desc, name", [me]);
  await page.goto("/money/worth", { waitUntil: "networkidle" });
  const add = async (kind: string, name: string, value: string) => {
    await page.getByRole("button", { name: "Add something" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("What it is").selectOption(kind);
    await sheet.getByLabel("Name", { exact: true }).fill(name);
    await sheet.getByLabel("Worth now, or still owed").fill(value);
    await sheet.getByRole("button", { name: "Add it" }).click();
    await expect(sheet.getByText("Added.")).toBeVisible();
    await sheet.getByRole("button", { name: "Close" }).click();
  };
  await add("vehicle", "Sample trailer", "9000");
  await add("loan", "Sample trailer loan", "4000");
  await expect(page.getByTestId("worth-difference")).toHaveText("$5,000.00");
  expect(await rows()).toEqual([{ side: "own", name: "Sample trailer", value_cents: "900000" }, { side: "owe", name: "Sample trailer loan", value_cents: "400000" }]);
  await page.getByRole("region", { name: "What you own" }).getByRole("button", { name: "Change" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Worth now, or still owed").fill("10000");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect.poll(async () => (await rows())[0].value_cents).toBe("1000000");
  await sheet.getByRole("button", { name: "Close" }).click();
  await shot(page, "money-worth");

  await page.getByRole("link", { name: "Lender packet" }).click();
  await expect(page.getByRole("heading", { name: "Bills that repeat" })).toBeVisible();
  await expect(page.getByText(/^Not tax advice/)).toBeVisible();
  await expect(page.getByText("Sample trailer loan")).toBeVisible();
  await shot(page, "money-packet");
  await page.getByRole("checkbox", { name: "Bills that repeat" }).uncheck();
  await page.getByRole("button", { name: "Show these" }).click();
  await expect(page).toHaveURL(/pick=1/);
  await expect(page.getByRole("heading", { name: "Bills that repeat" })).toHaveCount(0);

  await page.goto("/money/worth", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Remove: Sample trailer loan" }).click();
  await page.getByRole("button", { name: "Tap again to remove: Sample trailer loan" }).click();
  await expect.poll(async () => (await rows()).length).toBe(1);
});

test("More leads to the rest", async ({ page }) => {
  await signUpMember(page, "mmore");
  await page.goto("/money/more", { waitUntil: "networkidle" });
  for (const name of ["Categories", "Mileage", "Who can look", "Close a month", "Own and owe"]) await expect(page.getByRole("link", { name: new RegExp(`^${name}`) })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Barn billing/ })).toHaveCount(0);
  await shot(page, "money-more");
  await page.getByRole("link", { name: /^Own and owe/ }).click();
  await expect(page).toHaveURL(/\/money\/worth$/);
});
