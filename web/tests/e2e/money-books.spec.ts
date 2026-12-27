import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// The books: the overview, the list and changing a line, money in, own categories, found costs, and files.
test.setTimeout(120_000);
test.use({ actionTimeout: 15_000 });

type One = { id: string };
const userId = async (email: string) => (await sql<One>("select id from auth.users where email = $1", [email]))[0].id;
const horse = async (owner: string, name: string) => (await sql<One>("insert into horsegpt.animals (owner_id, name) values ($1, $2) returning id", [owner, name]))[0].id;
const spent = (me: string) => sql<{ cents: number; vendor: string | null; business_pct: number; paid_how: string | null; kind: string; parts: number }>(
  `select e.amount_cents::int cents, e.vendor, e.business_pct::int, e.paid_how, e.kind, (select count(*)::int from horsegpt.expense_splits s where s.expense_id = e.id) parts
     from horsegpt.expenses e where e.created_by = $1 order by e.created_at, e.amount_cents`, [me]);
const shot = async (page: Page, name: string) => {
  await checkA11y(page, name);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
};

async function member(page: Page, tag: string) {
  return userId(await signUpMember(page, tag));
}

test("write money out and in, be asked about the same bill, see the overview, change and remove a line", async ({ page }) => {
  const me = await member(page, "books");
  await horse(me, "Sample Pepper");
  await horse(me, "Sample Tuff");
  await page.goto("/money", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Nothing written down yet" })).toBeVisible();
  await shot(page, "money-empty");

  await page.getByRole("button", { name: "Add money out" }).click();
  let dlg = page.getByRole("dialog");
  await dlg.getByLabel("Amount ($)").fill("90");
  await dlg.getByLabel("Category").selectOption({ label: "Farrier" });
  await dlg.getByLabel("Paid to").fill("Sample Farrier Co");
  await dlg.getByLabel("How it was paid").selectOption("check");
  await dlg.getByLabel("Business part (%)").fill("50");
  await dlg.getByRole("button", { name: "Save expense" }).click();
  await expect(dlg.getByText("Saved $90.00 for farrier.")).toBeVisible();
  expect(await spent(me)).toEqual([{ cents: 9000, vendor: "Sample Farrier Co", business_pct: 50, paid_how: "check", kind: "farrier", parts: 0 }]);

  await dlg.getByLabel("Amount ($)").fill("90");
  await dlg.getByLabel("Category").selectOption({ label: "Farrier" });
  await dlg.getByLabel("Paid to").fill("sample farrier co");
  await dlg.getByRole("button", { name: "Save expense" }).click();
  await expect(dlg.getByText(/^Is this the same bill\?/)).toBeVisible();
  expect(await spent(me)).toHaveLength(1);
  await dlg.getByRole("button", { name: "Save it anyway" }).click();
  await expect(dlg.getByText("Saved $90.00 for farrier.")).toBeVisible();
  expect(await spent(me)).toHaveLength(2);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Add money in" }).click();
  dlg = page.getByRole("dialog");
  await dlg.getByLabel("Amount ($)").fill("500");
  await dlg.getByLabel("Category").selectOption({ label: "Lessons" });
  await dlg.getByLabel("Paid by").fill("Sample Student");
  await dlg.getByRole("button", { name: "Save money in" }).click();
  await expect(dlg.getByText("Wrote down $500.00 in.")).toBeVisible();
  await page.keyboard.press("Escape");
  const [got] = await sql<{ cents: number; payer: string; category_key: string }>("select amount_cents::int cents, payer, category_key from horsegpt.barnledger_entries where owner_id = $1", [me]);
  expect(got).toEqual({ cents: 50000, payer: "Sample Student", category_key: "lesson" });

  await expect(page.getByTestId("month-in")).toHaveText("$500.00");
  await expect(page.getByTestId("month-out")).toHaveText("$180.00");
  await expect(page.getByTestId("month-left")).toHaveText("$320.00");
  await shot(page, "money-overview");

  await page.getByRole("link", { name: "See everything in and out" }).click();
  await expect(page.getByTestId("line-count")).toHaveText("3");
  await page.getByText("Search and filters").click();
  await page.getByLabel("In or out").selectOption("in");
  await page.getByRole("button", { name: "Show these" }).click();
  await expect(page).toHaveURL(/dir=in/);
  await expect(page.getByTestId("line-count")).toHaveText("1");
  await shot(page, "money-list");

  await page.getByRole("link", { name: "Clear" }).click();
  await page.getByRole("link", { name: /^Change Farrier \$90\.00/ }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Change money out" })).toBeVisible();
  await page.getByLabel("Amount ($)").fill("120");
  await page.getByLabel("Sample Pepper").check();
  await page.getByLabel("Sample Tuff").check();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved.")).toBeVisible();
  await expect.poll(async () => (await spent(me)).filter((e) => e.cents === 12000 && e.parts === 2).length).toBe(1);
  await shot(page, "money-line");

  await page.getByRole("button", { name: /^Remove: Farrier \$120\.00/ }).click();
  await page.getByRole("button", { name: /^Tap again to remove: Farrier/ }).click();
  await expect(page).toHaveURL(/\/money\/list$/);
  await expect.poll(async () => (await spent(me)).length).toBe(1);
});

test("add, rename, set the tax line of, and hide an own category", async ({ page }) => {
  const me = await member(page, "cats");
  const mine = () => sql<{ label: string; tax_line: string | null; active: boolean; category_key: string }>("select label, tax_line, active, category_key from horsegpt.barnledger_categories where owner_id = $1", [me]);
  await page.goto("/money/categories", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Add a category" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Name").fill("Sample arena sand");
  await dlg.getByLabel("Tax line (Schedule F)").selectOption("28");
  await dlg.getByRole("button", { name: "Add category" }).click();
  await expect(dlg.getByText("Added Sample arena sand.")).toBeVisible();
  await page.keyboard.press("Escape");
  const [made] = await mine();
  expect(made).toMatchObject({ label: "Sample arena sand", tax_line: "28", active: true });
  expect(made.category_key).toMatch(/^m_[0-9a-f-]{36}$/);

  await page.getByRole("button", { name: "Change Sample arena sand" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("Sample footing");
  await page.getByRole("dialog").getByRole("button", { name: "Save category" }).click();
  await expect.poll(async () => (await mine())[0]?.label).toBe("Sample footing");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Hide: Sample footing" }).click();
  await expect.poll(async () => (await mine())[0]?.active).toBe(false);
  await shot(page, "money-categories");
});

test("found costs: add one to the books and leave one out", async ({ page }) => {
  const me = await member(page, "found");
  const [event] = await sql<One>("insert into horsegpt.events (owner_id, name, slug, starts_on) values ($1, 'Sample Jackpot', 'sample-jackpot-' || gen_random_uuid(), current_date) returning id", [me]);
  for (const [name, cents] of [["Sample Open 1D", 4000], ["Sample Youth", 2500]] as const) {
    const [cls] = await sql<One>("insert into horsegpt.classes (event_id, name) values ($1, $2) returning id", [event.id, name]);
    // Straight into the table as a paid entry: the guards for entering a class are not what is checked here.
    await sql(`set session_replication_role = replica;
      insert into horsegpt.entries (event_id, class_id, entrant_id, status, fee_cents) values ('${event.id}', '${cls.id}', '${me}', 'paid', ${cents})`);
  }
  await page.goto("/money", { waitUntil: "networkidle" });
  await expect(page.getByTestId("found-count")).toHaveText("2");
  await page.getByRole("link", { name: "Look at found costs" }).click();
  await shot(page, "money-found");
  await page.getByRole("form", { name: /^Add Entry: Sample Open 1D/ }).getByRole("button", { name: "Add to my books" }).click();
  await expect.poll(async () => (await spent(me)).map((e) => [e.cents, e.kind])).toEqual([[4000, "entries"]]);
  await page.getByRole("button", { name: /^Not mine to count: Entry: Sample Youth/ }).click();
  await page.getByRole("button", { name: /^Tap again to leave it out/ }).click();
  await expect.poll(async () => (await sql<{ n: number }>("select count(*)::int n from horsegpt.money_skips where created_by = $1", [me]))[0].n).toBe(1);
  await expect(page.getByRole("heading", { name: "Nothing waiting" })).toBeVisible();
});

test("bring in a file and download the books with money in", async ({ page }) => {
  const me = await member(page, "files");
  await page.goto("/money/files", { waitUntil: "networkidle" });
  await page.getByLabel("CSV file").setInputFiles({ name: "lines.csv", mimeType: "text/csv", buffer: Buffer.from("Date,Category,Horse,Amount,Vendor,Notes\n2026-02-03,Vet,,75.00,=Sample Clinic,Shots\n") });
  await page.getByRole("button", { name: "Import expenses" }).click();
  await expect(page.getByText("Added 1 expense from the spreadsheet file.")).toBeVisible();
  expect(await spent(me)).toMatchObject([{ cents: 7500, kind: "vet" }]);
  await sql(`insert into horsegpt.barnledger_entries (owner_id, category_key, amount_cents, occurred_on, payer) values ($1, 'lesson', 20000, '2026-02-04', 'Sample Student')`, [me]);
  await shot(page, "money-files");
  const get = async (layout: string) => (await page.request.get(`/money/export?layout=${layout}&from=2026-01-01&to=2026-12-31`)).text();
  const quickbooks = await get("quickbooks");
  expect(quickbooks).toContain(",-75.00");
  expect(quickbooks).toContain("Sample Student - Lessons,200.00");
  expect(await get("full")).toContain("'=Sample Clinic,Shots,Out");
  expect(await get("schedulef")).toContain("Veterinary");
});
