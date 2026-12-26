import { test, expect, type BrowserContextOptions, type Browser, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Invoices for a barn (draft, send, payments, estimates, late fee, private link, own clients) and co-owners' parts.
// Runs against a local Supabase with every migration.
test.setTimeout(150_000);
test.use({ actionTimeout: 15_000 });

type One = { id: string };
const userId = async (email: string) => (await sql<One>("select id from auth.users where email = $1", [email]))[0].id;
const newBarn = async (owner: string) => (await sql<One>(`insert into horsegpt.profiles (owner_id, kind, name, slug) values ($1, 'farm', 'Sample Invoice Ranch', 'sample-inv-' || gen_random_uuid()::text) returning id`, [owner]))[0].id;
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
const ID = /\/money\/invoices\/([0-9a-f-]{36})/;
const openedId = async (page: Page) => { await expect(page).toHaveURL(ID); return ID.exec(page.url())![1]; };
const invoice = async (id: string) => (await sql<{ status: string; kind: string; answer: string | null; total: string; paid: string }>(
  `select i.status, i.kind, i.answer, coalesce((select sum(amount_cents) from horsegpt.invoice_lines where invoice_id = i.id), 0)::text total,
          coalesce((select sum(amount_cents) from horsegpt.invoice_payments where invoice_id = i.id), 0)::text paid from horsegpt.client_invoices i where i.id = $1`, [id]))[0];
const another = async (browser: Browser) => browser.newContext({ ...(test.info().project.use as BrowserContextOptions) });

test("own books say invoices come from a barn", async ({ page }) => {
  await signUpMember(page, "inv-own");
  await page.goto("/money/invoices", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Invoices come from a barn or business page" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open your profiles" })).toBeVisible();
  await checkA11y(page, "invoices-own-books");
  await shot(page, "invoices-own-books");
});

test("make an invoice for a new client, send it, take payments and cancel another", async ({ page }) => {
  const me = await userId(await signUpMember(page, "inv-barn"));
  const barn = await newBarn(me);
  const [expense] = await sql<One>(`insert into horsegpt.expenses (created_by, barn_id, kind, amount_cents, spent_on, vendor, billable_to_client)
    values ($1, $2, 'farrier', 9000, current_date, 'Sample Farrier', true) returning id`, [me, barn]);

  await page.goto(`/money/invoices?book=b-${barn}`, { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "New invoice" }).click();
  await page.getByRole("button", { name: "Add a client without an account" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Name").fill("Sample Outside Client");
  await sheet.getByRole("button", { name: "Add client" }).click();
  await expect(sheet.getByText("Client added.")).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();
  await page.getByLabel("Who it is for").selectOption({ label: "Sample Outside Client" });

  const first = page.getByTestId("line").first();
  await first.getByLabel("What it is").fill("Board for the month");
  await first.getByLabel("Price each ($)").fill("650");
  await page.getByRole("button", { name: "Add a line" }).click();
  await expect(page.getByTestId("line")).toHaveCount(2);
  await page.getByRole("button", { name: "Remove line 2" }).click();
  await page.getByRole("button", { name: /^Put on this invoice/ }).click();
  await expect(page.getByTestId("total")).toHaveText("$740.00");
  await checkA11y(page, "invoice-new");
  await noSideScroll(page);
  await shot(page, "invoice-new");
  await page.getByRole("button", { name: "Save draft" }).click();
  const id = await openedId(page);
  expect(await invoice(id)).toMatchObject({ status: "draft", total: "74000" });
  expect(await sql("select expense_id from horsegpt.invoice_lines where invoice_id = $1 and expense_id is not null", [id])).toEqual([{ expense_id: expense.id }]);

  await page.getByRole("link", { name: "Change draft" }).click();
  await page.getByTestId("line").filter({ has: page.locator('input[value="Board for the month"]') }).getByLabel("How many").fill("2");
  await expect(page.getByTestId("total")).toHaveText("$1,390.00");
  await page.getByRole("button", { name: "Save draft" }).click();
  await openedId(page);
  await expect.poll(async () => (await invoice(id)).total).toBe("139000");

  await page.getByRole("button", { name: "Send invoice" }).click();
  await expect(page.getByTestId("balance")).toHaveText("$1,390.00");
  await expect.poll(async () => (await invoice(id)).status).toBe("sent");

  await page.getByLabel("Amount ($)").fill("390");
  await page.getByLabel("Note", { exact: true }).fill("Sample note for the barn");
  await page.getByRole("button", { name: "Write down a payment" }).click();
  await expect(page.getByTestId("balance")).toHaveText("$1,000.00");
  await expect(page.getByTestId("payment")).toContainText("Sample note for the barn");
  expect(await invoice(id)).toMatchObject({ status: "sent", paid: "39000" });
  await expect(page.getByRole("button", { name: /^Cancel invoice/ })).toHaveCount(0);
  await checkA11y(page, "invoice-part-paid");
  await noSideScroll(page);
  await shot(page, "invoice-part-paid");

  await page.goto(`/money/invoices?book=b-${barn}`, { waitUntil: "networkidle" });
  await expect(page.getByTestId("owed")).toHaveText("$1,000.00");
  await expect(page.getByTestId("invoice-row")).toContainText("Part paid");
  await checkA11y(page, "invoices-list");
  await shot(page, "invoices-list");
  await page.goto("/barn/billing", { waitUntil: "networkidle" });
  await expect(page.getByTestId("invoice")).toContainText("Sample Outside Client");
  await expect(page.getByTestId("open-total")).toHaveText("$1,000.00");

  await page.goto(`/money/invoices/${id}?book=b-${barn}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^Take back/ }).click();
  await page.getByRole("button", { name: /^Tap again to take back/ }).click();
  await expect(page.getByTestId("payment")).toHaveCount(0);
  expect((await invoice(id)).paid).toBe("0");

  // Past due: a late fee goes on, then it is paid in full.
  await sql("update horsegpt.client_invoices set due_on = current_date - 5 where id = $1", [id]);
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Add a late fee" }).click();
  await page.getByRole("dialog").getByLabel("Late fee ($)").fill("25");
  await page.getByRole("dialog").getByRole("button", { name: "Add late fee" }).click();
  await expect.poll(async () => (await invoice(id)).total).toBe("141500");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await page.getByLabel("Amount ($)").fill("1415");
  await page.getByRole("button", { name: "Write down a payment" }).click();
  await expect(page.getByTestId("balance")).toHaveText("$0.00");
  expect(await invoice(id)).toMatchObject({ status: "paid", paid: "141500" });

  // Copy it, send the copy, cancel the copy.
  await page.getByRole("button", { name: "Copy", exact: true }).click();
  await expect.poll(() => ID.exec(page.url())?.[1]).not.toBe(id);
  const copy = await openedId(page);
  await page.getByRole("button", { name: "Send invoice" }).click();
  await expect(page.getByRole("button", { name: /^Cancel invoice/ })).toBeVisible();
  await page.getByRole("button", { name: /^Cancel invoice/ }).click();
  await page.getByRole("button", { name: /^Tap again to cancel/ }).click();
  await expect.poll(async () => (await invoice(copy)).status).toBe("void");
});

test("an estimate becomes an invoice and a team client gets a reminder", async ({ page, browser }) => {
  const me = await userId(await signUpMember(page, "inv-est"));
  const barn = await newBarn(me);
  const ctx = await another(browser);
  const client = await userId(await signUpMember(await ctx.newPage(), "inv-client"));
  await ctx.close();
  await sql(`insert into horsegpt.barn_members (barn_id, user_id, role, invited_by, accepted_at) values ($1, $2, 'client', $3, now())`, [barn, client, me]);

  await page.goto(`/money/invoices/new?book=b-${barn}`, { waitUntil: "networkidle" });
  await page.getByLabel("What this is").selectOption("estimate");
  await page.getByLabel("What it is").fill("Training, one month");
  await page.getByLabel("Price each ($)").fill("900");
  await page.getByRole("button", { name: "Save draft" }).click();
  const estimate = await openedId(page);
  await page.getByRole("button", { name: "Send estimate" }).click();
  await expect(page.getByText("Waiting for an answer")).toBeVisible();
  await checkA11y(page, "estimate-sent");
  await shot(page, "estimate-sent");
  await page.goto(`/money/invoices?show=estimates&book=b-${barn}`, { waitUntil: "networkidle" });
  await page.getByTestId("invoice-row").getByRole("link").click();
  await page.getByRole("button", { name: "Make invoice from estimate" }).click();
  await expect.poll(() => ID.exec(page.url())?.[1]).not.toBe(estimate);
  const made = await openedId(page);
  expect(await invoice(made)).toMatchObject({ kind: "invoice", status: "draft", total: "90000" });
  expect((await invoice(estimate)).answer).toBe("yes");

  await page.getByRole("button", { name: "Send invoice" }).click();
  await page.getByRole("button", { name: /^Remind/ }).click();
  await expect.poll(async () => (await sql<{ reminded: boolean }>("select reminded_at is not null reminded from horsegpt.client_invoices where id = $1", [made]))[0].reminded).toBe(true);
});

test("a closed month takes no payment and no late fee on an invoice", async ({ page }) => {
  const me = await userId(await signUpMember(page, "inv-closed"));
  const barn = await newBarn(me);
  const [client] = await sql<One>("insert into horsegpt.money_clients (barn_id, created_by, name) values ($1, $2, 'Sample Client') returning id", [barn, me]);
  const [inv] = await sql<One>("insert into horsegpt.client_invoices (barn_id, created_by, client_id, status, number, due_on) values ($1, $2, $3, 'sent', 'S-1', current_date - 50) returning id", [barn, me, client.id]);
  await sql("insert into horsegpt.invoice_lines (invoice_id, description, unit_cents) values ($1, 'Board', 60000)", [inv.id]);
  await sql("insert into horsegpt.invoice_payments (invoice_id, amount_cents, paid_on, paid_how) values ($1, 10000, current_date - 45, 'check')", [inv.id]);
  await sql("insert into horsegpt.money_locks (created_by, barn_id, through_on) values ($1, $2, current_date - 40)", [me, barn]);
  const [{ day }] = await sql<{ day: string }>("select (current_date - 42)::text as day");

  await page.goto(`/money/invoices/${inv.id}?book=b-${barn}`, { waitUntil: "networkidle" });
  await page.getByLabel("Day it came in").fill(day);
  await page.getByRole("button", { name: "Write down a payment" }).click();
  await expect(page.getByText("That month is closed. Open it again under Close a month first.")).toBeVisible();
  await page.getByRole("button", { name: "Add a late fee" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Late fee ($)").fill("25");
  await sheet.getByRole("button", { name: "Add late fee" }).click();
  await expect(sheet.getByText(/^Part of this invoice was paid in a closed month/)).toBeVisible();
  expect(await invoice(inv.id)).toMatchObject({ status: "sent", total: "60000", paid: "10000" });
});

test("the barn's own clients can be added, changed and put away", async ({ page }) => {
  const me = await userId(await signUpMember(page, "inv-clients"));
  const barn = await newBarn(me);
  await page.goto(`/money/clients?book=b-${barn}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Add a client", exact: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Name").fill("Sample Walk In");
  await sheet.getByLabel("Email").fill("walkin@example.test");
  await sheet.getByRole("button", { name: "Add client" }).click();
  await expect(sheet.getByText("Client added.")).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();
  const row = page.getByTestId("client").filter({ hasText: "Sample Walk In" });
  await row.getByRole("button", { name: "Change" }).click();
  await page.getByRole("dialog").getByLabel("Phone").fill("555-0100");
  await page.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();
  await expect.poll(async () => (await sql<{ phone: string }>("select phone from horsegpt.money_clients where barn_id = $1", [barn]))[0]?.phone).toBe("555-0100");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await checkA11y(page, "clients");
  await noSideScroll(page);
  await shot(page, "clients");
  await row.getByRole("button", { name: /^Put away/ }).click();
  await row.getByRole("button", { name: /^Tap again to put away/ }).click();
  await expect.poll(async () => (await sql<{ away: boolean }>("select archived_at is not null away from horsegpt.money_clients where barn_id = $1", [barn]))[0].away).toBe(true);
  await page.getByText("Put away", { exact: true }).first().click();
  await page.getByRole("button", { name: /^Bring back/ }).click();
  await expect.poll(async () => (await sql<{ away: boolean }>("select archived_at is not null away from horsegpt.money_clients where barn_id = $1", [barn]))[0].away).toBe(false);
});

test("a private link opens one invoice for someone signed out, and stops with the switch", async ({ page, browser }) => {
  const me = await userId(await signUpMember(page, "inv-link"));
  const barn = await newBarn(me);
  const [c] = await sql<One>(`insert into horsegpt.money_clients (barn_id, created_by, name) values ($1, $2, 'Sample Link Client') returning id`, [barn, me]);
  const [i] = await sql<One>(`insert into horsegpt.client_invoices (barn_id, client_id, status, issued_on, due_on, number, created_by)
    values ($1, $2, 'sent', current_date, current_date + 10, 'SAMPLE-1', $3) returning id`, [barn, c.id, me]);
  await sql(`insert into horsegpt.invoice_lines (invoice_id, description, unit_cents) values ($1, 'Sample hauling', 12500)`, [i.id]);
  const flag = (on: boolean) => sql("update horsegpt.feature_flags set enabled = $1 where key = 'money_invoice_links'", [on]);
  await flag(true);
  const ctx = await another(browser);
  try {
    await page.goto(`/money/invoices/${i.id}?book=b-${barn}`, { waitUntil: "networkidle" });
    await expect(async () => {
      await page.reload({ waitUntil: "networkidle" });
      await expect(page.getByRole("button", { name: "Make a private link" })).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 40_000 });
    await page.getByRole("button", { name: "Make a private link" }).click();
    const url = await page.getByLabel("Private link").inputValue();
    expect(url).toMatch(/\/invoice\/[0-9a-f]{64}$/);
    await shot(page, "invoice-private-link");

    const guest = await ctx.newPage();
    const ok = await guest.goto(url);
    expect(ok?.status()).toBe(200);
    await expect(guest.getByRole("heading", { level: 1, name: "Invoice" })).toBeVisible();
    await expect(guest.getByText("Sample hauling")).toBeVisible();
    await expect(guest.getByText("Sample Link Client")).toBeVisible();
    await expect(guest.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");
    await expect(guest.getByText("Paid so far")).toHaveCount(0);
    // part of it came in: the link shows what the invoice came to, what was paid and what is left
    await sql("insert into horsegpt.invoice_payments (invoice_id, amount_cents, paid_on, paid_how) values ($1, 2500, current_date, 'check')", [i.id]);
    await guest.reload();
    await expect(guest.getByText("Paid so far").locator("..")).toContainText("$25.00");
    await expect(guest.getByText("Total", { exact: true }).locator("..")).toContainText("$125.00");
    await expect(guest.getByText("Still owed").locator("..")).toContainText("$100.00");
    await checkA11y(guest, "invoice-public");
    await noSideScroll(guest);
    await shot(guest, "invoice-public");

    await guest.goto(url.replace(/.$/, (x) => (x === "0" ? "1" : "0")));
    await expect(guest.getByRole("heading", { name: "That link doesn't work" })).toBeVisible();
    await expect(guest.getByText("Sample hauling")).toHaveCount(0);
    await flag(false);
    await guest.goto(url);
    await expect(guest.getByRole("heading", { name: "That link doesn't work" })).toBeVisible();
    await shot(guest, "invoice-link-off");
  } finally { await flag(false); await ctx.close(); }
});

test("co-owners' parts: settle what is owed to me and say I paid mine", async ({ page, browser }) => {
  const me = await userId(await signUpMember(page, "inv-share"));
  const ctx = await another(browser);
  const other = await userId(await signUpMember(await ctx.newPage(), "inv-partner"));
  await ctx.close();
  const [horse] = await sql<One>(`insert into horsegpt.animals (owner_id, name) values ($1, 'Sample Shared Mare') returning id`, [me]);
  const part = async (payer: string, ower: string, name: string, cents: number) => {
    const [e] = await sql<One>(`insert into horsegpt.expenses (created_by, animal_id, kind, amount_cents, spent_on, vendor) values ($1, $2, 'vet', $3, current_date, 'Sample Vet') returning id`, [payer, horse.id, cents * 2]);
    return (await sql<One>(`insert into horsegpt.money_shares (expense_id, animal_id, created_by, user_id, party_name, share_pct, amount_cents) values ($1, $2, $3, $4, $5, 50, $6) returning id`, [e.id, horse.id, payer, ower, name, cents]))[0].id;
  };
  const owedToMe = await part(me, other, "Sample Partner", 4000);
  const iOwe = await part(other, me, "Sample Me", 2500);
  const status = async (id: string) => (await sql<{ status: string }>("select status from horsegpt.money_shares where id = $1", [id]))[0].status;

  await page.goto("/money/shared", { waitUntil: "networkidle" });
  const mine = page.getByRole("region", { name: "Owed to you" });
  const theirs = page.getByRole("region", { name: "You owe" });
  await expect(mine.getByTestId("person-total")).toHaveText("$40.00");
  await expect(theirs.getByTestId("person-total")).toHaveText("$25.00");
  await checkA11y(page, "shared");
  await noSideScroll(page);
  await shot(page, "shared");
  await theirs.getByRole("button", { name: /^I paid this/ }).click();
  await expect.poll(() => status(iOwe)).toBe("said_paid");
  await mine.getByRole("button", { name: /^Mark settled/ }).click();
  await expect.poll(() => status(owedToMe)).toBe("settled");
  await expect(mine.getByTestId("person-total")).toHaveText("$0.00");
  await mine.getByText("Done", { exact: true }).click();
  await mine.getByRole("button", { name: /^Still owed/ }).click();
  await expect.poll(() => status(owedToMe)).toBe("owed");
  await mine.getByRole("button", { name: /^Let it go/ }).click();
  await mine.getByRole("button", { name: /^Tap again to let it go/ }).click();
  await expect.poll(() => status(owedToMe)).toBe("waived");
});
