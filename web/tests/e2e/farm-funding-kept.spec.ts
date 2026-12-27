import { test, expect, type Page } from "@playwright/test";
import { type One, userId, newHorse, day, sheet, newLoan, newLoss, look } from "./farm-funding-parts";
import { signUpMember, sql } from "./helpers";

// FarmFund, what a change must not lose: a horse since sold, a program switched off, a payment made while a form was open.
// Runs against a local Supabase with every migration.
test.setTimeout(150_000);
test.use({ actionTimeout: 15_000 });

test("changing a loss keeps a horse since sold and a program Admin switched off", async ({ page }) => {
  const buyer = await userId(await signUpMember(page, "fundbuyer"));
  await page.context().clearCookies();
  const me = await userId(await signUpMember(page, "fundkeep")), horse = await newHorse(me), id = await newLoss(me);
  // A program of its own, so switching it off touches no other test.
  const [p] = await sql<One>("insert into horsegpt.fund_programs (program_key, name, agency, kind, summary, link, source_url, due_month, due_day, after_loss, active) select $1, 'Sample storm program', agency, kind, summary, link, source_url, 3, 1, true, false from horsegpt.fund_programs where program_key = 'usda_lip' returning id", [`sample_${me.slice(0, 8)}`]);
  try {
    await sql("update horsegpt.fund_losses set animal_id = $2, program_id = $3 where id = $1", [id, horse, p.id]);
    await sql("with allow as materialized (select set_config('horsegpt.allow_transfer', 'on', true) v) update horsegpt.animals set owner_id = $2 from allow where id = $1 and v = 'on'", [horse, buyer]);
    await page.goto("/fund/losses", { waitUntil: "networkidle" });
    await expect(page.getByText("Report it by")).toBeVisible();
    await expect(page.getByText("Pick a program to get its last day.")).toHaveCount(0);
    await page.goto(`/fund/losses/${id}`, { waitUntil: "networkidle" });
    for (const text of ["Sample Dusty Rose", "Sample storm program"]) await expect(page.locator("dl").getByText(text, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Change this loss" }).click();
    const change = sheet(page, "Change this loss");
    await expect(change.getByLabel("Horse", { exact: true })).toHaveValue(horse);
    await expect(change.getByLabel("Program you may report it to")).toHaveValue(p.id);
    await look(page, "fund-loss-kept");
    await change.getByLabel("Where").fill("Sample south field");
    await change.getByRole("button", { name: "Save changes" }).click();
    await expect(change.getByText("Saved.", { exact: false }).first()).toBeVisible();
    expect(await sql("select place, animal_id, program_id from horsegpt.fund_losses where id = $1", [id])).toEqual([{ place: "Sample south field", animal_id: horse, program_id: p.id }]);
    expect(await sql("select 1 from horsegpt.calendar_events where source_table = 'fund_losses' and source_id = $1 and status = 'open'", [id])).toHaveLength(1);
  } finally { await sql("delete from horsegpt.fund_programs where id = $1", [p.id]); }
});

test("a barn's own horse with no costs yet can go on a barn's loss", async ({ page }) => {
  const me = await userId(await signUpMember(page, "fundbarn")), horse = await newHorse(me);
  const [barn] = await sql<One>("insert into horsegpt.profiles (owner_id, kind, slug, name, visibility) values ($1, 'farm', $2, 'Sample Barn', 'private') returning id", [me, `sample-${me.slice(0, 8)}`]);
  await sql("insert into horsegpt.barn_horses (barn_id, animal_id, added_by) values ($1, $2, $3) on conflict do nothing", [barn.id, horse, me]);
  await page.goto(`/fund/losses?book=b-${barn.id}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Log a loss" }).click();
  const add = sheet(page, "Log a loss");
  await add.getByLabel("What was lost").fill("Sample barn mare");
  await add.getByLabel("Horse", { exact: true }).selectOption(horse);
  await add.getByRole("button", { name: "Log loss" }).click();
  await expect(page.getByRole("link", { name: "Sample barn mare" })).toBeVisible();
  expect(await sql("select barn_id, animal_id from horsegpt.fund_losses where created_by = $1", [me])).toEqual([{ barn_id: barn.id, animal_id: horse }]);
});

test("a loan form opened before a payment is refused after it, and a fresh one saves", async ({ page, context }) => {
  const me = await userId(await signUpMember(page, "fundstale")), id = await newLoan(me);
  const open = async (p: Page) => { await p.goto(`/fund/loans/${id}`, { waitUntil: "networkidle" }); await p.getByRole("button", { name: "Change this loan" }).click(); return sheet(p, "Change this loan"); };
  const old = await open(page), other = await context.newPage();
  await other.goto(`/fund/loans/${id}`, { waitUntil: "networkidle" });
  await other.getByRole("button", { name: "Mark it paid" }).click();
  await expect(other.getByText("Last one marked paid")).toBeVisible();
  const loan = () => sql("select name, owed_cents::int owed, (select count(*)::int from horsegpt.fund_loan_payments x where x.loan_id = l.id and x.paid_on is not null) paid from horsegpt.fund_loans l where id = $1", [id]);
  await old.getByLabel("Name of the loan").fill("Sample new name");
  await old.getByRole("button", { name: "Save changes" }).click();
  await expect(old.getByText("What is owed changed since you opened this. Reload the page and try again.")).toBeVisible();
  await look(page, "fund-loan-stale");
  expect(await loan()).toEqual([{ name: "Sample tractor loan", owed: 100_000, paid: 1 }]);
  const fresh = await open(page);
  await fresh.getByLabel("Name of the loan").fill("Sample new name");
  await fresh.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Loan" })).toBeVisible();
  await expect.poll(loan).toEqual([{ name: "Sample new name", owed: 100_000, paid: 1 }]);
});
