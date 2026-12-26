import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Money, people side: crew pay, insurance and the receipt reader. Runs against a local Supabase with every migration.

async function newMember(page: Page, tag: string) {
  const email = await signUpMember(page, tag);
  const [u] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  return u.id;
}
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
const sheet = (page: Page, name: string) => page.getByRole("dialog", { name });
const closeSheet = (page: Page, name: string) => sheet(page, name).getByRole("button", { name: "Close" }).click();

test("crew: add a person, add hours, write down pay, take it back, 1099 note, put away", async ({ page }) => {
  const me = await newMember(page, "crew");
  await page.goto("/money/crew");
  await expect(page.getByRole("heading", { level: 1, name: "Crew pay" })).toBeVisible();
  await expect(page.getByText("doesn't run payroll").or(page.getByRole("heading", { name: "Nobody on your crew yet" })).first()).toBeVisible();

  await page.getByRole("button", { name: "Add a person" }).click();
  const add = sheet(page, "Add a person");
  await add.getByLabel("Name").fill("Sample Jesse Hand");
  await add.getByLabel("Usual pay ($)").fill("20");
  await add.getByRole("button", { name: "Add person" }).click();
  await expect(page.getByRole("heading", { name: "Sample Jesse Hand" })).toBeVisible();
  const [person] = await sql<{ id: string; pay_by: string; rate_cents: string }>(`select id, pay_by, rate_cents from horsegpt.money_crew where created_by = $1`, [me]);
  expect([person.pay_by, Number(person.rate_cents)]).toEqual(["hour", 2000]);

  await page.getByRole("button", { name: /^Add hours/ }).click();
  const hours = sheet(page, "Add hours");
  await hours.getByLabel("How many hours").fill("4");
  await hours.getByLabel("What they did").fill("Stalls");
  await hours.getByRole("button", { name: "Save" }).click();
  await expect(hours.getByText("Added.")).toBeVisible();
  await closeSheet(page, "Add hours");
  await expect(page.getByText("$80.00").first()).toBeVisible();
  const [work] = await sql<{ amount_cents: string }>(`select amount_cents from horsegpt.money_work where crew_id = $1`, [person.id]);
  expect(Number(work.amount_cents)).toBe(8000);
  await checkA11y(page, "money-crew");
  await shot(page, "money-crew");

  await page.getByRole("link", { name: /^Work and pay/ }).click();
  await expect(page.getByTestId("crew-owed")).toHaveText("$80.00");
  await page.getByRole("button", { name: "Write down pay" }).click();
  const pay = sheet(page, "Write down pay");
  await pay.getByLabel("How you paid").selectOption("cash");
  await pay.getByRole("button", { name: "Write down pay" }).click();
  await expect(pay.getByText("Written down: $80.00.")).toBeVisible();
  await closeSheet(page, "Write down pay");
  await expect(page.getByTestId("crew-owed")).toHaveText("$0.00");
  const paid = await sql<{ amount_cents: number; paid_how: string; expense_id: string }>(`select amount_cents, paid_how, expense_id from horsegpt.crewpay_runs where crew_id = $1`, [person.id]);
  expect(paid).toHaveLength(1);
  expect([paid[0].amount_cents, paid[0].paid_how]).toEqual([8000, "cash"]);
  expect(await sql(`select 1 from horsegpt.expenses where id = $1`, [paid[0].expense_id])).toHaveLength(1);
  await checkA11y(page, "money-crew-person");
  await shot(page, "money-crew-person");

  await page.getByRole("button", { name: /^Take back:/ }).click();
  await page.getByRole("button", { name: /^Tap again to take back/ }).click();
  await expect(page.getByTestId("crew-owed")).toHaveText("$80.00");
  expect(await sql(`select 1 from horsegpt.crewpay_runs where crew_id = $1`, [person.id])).toHaveLength(0);
  expect(await sql(`select 1 from horsegpt.expenses where id = $1`, [paid[0].expense_id])).toHaveLength(0);

  await page.getByRole("button", { name: /^Remove:/ }).click();
  await page.getByRole("button", { name: /^Tap again to remove/ }).click();
  await expect(page.getByText("Nothing written down yet.")).toBeVisible();
  expect(await sql(`select 1 from horsegpt.money_work where crew_id = $1`, [person.id])).toHaveLength(0);

  // A flat $2,000 to a contractor reaches the 1099 line.
  await page.getByRole("button", { name: "Write down pay" }).click();
  await pay.getByLabel("Flat amount ($)").fill("2000");
  await pay.getByRole("button", { name: "Write down pay" }).click();
  await expect(pay.getByText("Written down: $2,000.00.")).toBeVisible();
  await closeSheet(page, "Write down pay");
  await expect(page.getByText("may need a 1099-NEC")).toBeVisible();
  await expect(page.getByText("W-9 on file: no")).toBeVisible();
  await page.getByRole("button", { name: "Change", exact: true }).click();
  const change = sheet(page, "Change this person");
  await change.getByLabel("W-9 on file").check();
  await change.getByRole("button", { name: "Save changes" }).click();
  await expect(change.getByText("Saved.", { exact: false }).first()).toBeVisible();
  await closeSheet(page, "Change this person");
  await expect(page.getByText("W-9 on file: yes")).toBeVisible();
  const [w9] = await sql<{ form_on_file: boolean }>(`select form_on_file from horsegpt.money_crew where id = $1`, [person.id]);
  expect(w9.form_on_file).toBe(true);

  await page.getByRole("button", { name: /^Put away:/ }).click();
  await page.getByRole("button", { name: /^Tap again to put away/ }).click();
  await expect(page.getByRole("button", { name: /^Bring back:/ })).toBeVisible();
  const [gone] = await sql<{ away: boolean }>(`select archived_at is not null as away from horsegpt.money_crew where id = $1`, [person.id]);
  expect(gone.away).toBe(true);
  await page.getByRole("button", { name: /^Bring back:/ }).click();
  await expect(page.getByRole("button", { name: /^Put away:/ })).toBeVisible();
});

test("crew: bring in clocked hours for a person on the barn team", async ({ page }) => {
  const me = await newMember(page, "clock");
  const [barn] = await sql<{ id: string }>(`insert into horsegpt.profiles (owner_id, kind, name, slug) values ($1, 'farm', 'Sample Clock Barn', 'sample-clock-' || gen_random_uuid()::text) returning id`, [me]);
  await sql(`insert into horsegpt.time_entries (barn_id, user_id, clock_in, clock_out, note) values ($1, $2, now() - interval '1 day', now() - interval '1 day' + interval '3 hours', 'Fed and turned out')`, [barn.id, me]);
  await page.goto(`/money/crew?book=b-${barn.id}`);
  await page.getByRole("button", { name: "Add a person" }).click();
  const add = sheet(page, "Add a person");
  await add.getByLabel("From the barn team").selectOption(me);
  await add.getByLabel("Usual pay ($)").fill("15");
  await add.getByRole("button", { name: "Add person" }).click();
  await page.getByRole("link", { name: /^Work and pay/ }).click();
  await page.getByRole("button", { name: /^Bring in clocked hours/ }).click();
  await expect(page.getByTestId("crew-owed")).toHaveText("$45.00");
  const rows = await sql<{ qty: string; time_entry_id: string | null }>(`select w.qty, w.time_entry_id from horsegpt.money_work w join horsegpt.money_crew c on c.id = w.crew_id where c.barn_id = $1`, [barn.id]);
  expect(rows).toHaveLength(1);
  expect(Number(rows[0].qty)).toBe(3);
  // Each stretch comes in once.
  await page.getByRole("button", { name: /^Bring in clocked hours/ }).click();
  await expect(page.getByText("No new clocked hours to bring in.")).toBeVisible();
});

test("insurance: add a policy, call the claim line, work a claim, change and remove", async ({ page }) => {
  const me = await newMember(page, "insure");
  const soon = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
  await page.goto("/money/insurance");
  await expect(page.getByRole("heading", { level: 1, name: "Insurance" })).toBeVisible();
  await page.getByRole("button", { name: "Add a policy" }).click();
  const add = sheet(page, "Add a policy");
  await add.getByLabel("Kind").selectOption("medical");
  await add.getByLabel("Insurance company").fill("Sample Mutual");
  await add.getByLabel("Claim phone").fill("(555) 010-2000");
  await add.getByLabel("Premium ($)").fill("450");
  await add.getByLabel("Ends").fill(soon);
  await add.getByRole("button", { name: "Add policy" }).click();
  await expect(page.getByRole("heading", { name: "Sample Mutual" })).toBeVisible();
  await expect(page.getByText("Ends soon")).toBeVisible();
  await expect(page.getByRole("link", { name: /Call the claim line/ })).toHaveAttribute("href", "tel:5550102000");
  const [policy] = await sql<{ id: string; kind: string; premium_cents: string }>(`select id, kind, premium_cents from horsegpt.stablecover_policies where owner_id = $1`, [me]);
  expect([policy.kind, Number(policy.premium_cents)]).toEqual(["medical", 45000]);
  expect(await sql(`select 1 from horsegpt.calendar_events where source_table = 'stablecover_policies' and source_id = $1`, [policy.id])).toHaveLength(1);

  await page.getByRole("button", { name: /^Add a claim/ }).click();
  const claim = sheet(page, "Add a claim");
  await claim.getByLabel("What happened").fill("Colic visit");
  await claim.getByLabel("Amount claimed ($)").fill("900");
  await claim.getByRole("button", { name: "Add claim" }).click();
  await expect(claim.getByText("Added.")).toBeVisible();
  await closeSheet(page, "Add a claim");
  await expect(page.getByText("Colic visit")).toBeVisible();

  await page.getByRole("button", { name: /^Change claim/ }).click();
  const fix = sheet(page, "Change this claim");
  await fix.getByLabel("Where it stands").selectOption("paid");
  await fix.getByLabel("Amount they paid ($)").fill("700");
  await fix.getByRole("button", { name: "Save changes" }).click();
  await expect(fix.getByText("Saved.", { exact: false }).first()).toBeVisible();
  await closeSheet(page, "Change this claim");
  const [c] = await sql<{ status: string; asked_cents: string; paid_cents: string }>(`select status, asked_cents, paid_cents from horsegpt.money_claims where policy_id = $1`, [policy.id]);
  expect([c.status, Number(c.asked_cents), Number(c.paid_cents)]).toEqual(["paid", 90000, 70000]);
  await checkA11y(page, "money-insurance");
  await shot(page, "money-insurance");

  await page.getByRole("button", { name: /^Change ?: Sample Mutual/ }).click();
  const change = sheet(page, "Change this policy");
  await change.getByLabel("Deductible ($)").fill("250");
  await change.getByRole("button", { name: "Save changes" }).click();
  await expect(change.getByText("Saved.", { exact: false }).first()).toBeVisible();
  await closeSheet(page, "Change this policy");
  const [d] = await sql<{ deductible_cents: string }>(`select deductible_cents from horsegpt.stablecover_policies where id = $1`, [policy.id]);
  expect(Number(d.deductible_cents)).toBe(25000);

  await page.getByRole("button", { name: /^Remove claim:/ }).click();
  await page.getByRole("button", { name: /^Tap again to remove:/ }).click();
  await expect(page.getByText("No claims written down.")).toBeVisible();
  await page.getByRole("button", { name: /^Remove policy:/ }).click();
  await page.getByRole("button", { name: /^Tap again to remove it and its claims/ }).click();
  await expect(page.getByRole("heading", { name: "No policies yet" })).toBeVisible();
  expect(await sql(`select 1 from horsegpt.stablecover_policies where id = $1`, [policy.id])).toHaveLength(0);
});

// 1x1 PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const readSwitch = (on: boolean) => sql(`update horsegpt.feature_flags set enabled = $1 where key = 'money_receipt_read'`, [on]);

async function openMoneyOut(page: Page) {
  await page.goto("/money");
  await page.getByRole("button", { name: "Add money out" }).first().click();
  const form = sheet(page, "Add money out");
  await expect(form.getByLabel("Receipts, photos, screenshots or PDFs")).toBeVisible();
  return form;
}

test("receipt reader: no button while off; when on it fills the boxes and saves nothing", async ({ page }) => {
  const me = await newMember(page, "receipt");
  await readSwitch(false);
  const off = await openMoneyOut(page);
  await expect(off.getByRole("button", { name: "Read this receipt" })).toHaveCount(0);

  await readSwitch(true);
  try {
    // The app keeps a switch for a few seconds, so look again until the button is there.
    await expect(async () => {
      const form = await openMoneyOut(page);
      await expect(form.getByRole("button", { name: "Read this receipt" })).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 40_000 });
    const form = sheet(page, "Add money out");
    await form.getByLabel("Receipts, photos, screenshots or PDFs").setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: PNG });
    await form.getByRole("button", { name: "Read this receipt" }).click();
    await expect(form.getByText("Filled in from the receipt.", { exact: false })).toBeVisible({ timeout: 30_000 });
    await expect(form.getByLabel("Amount ($)")).toHaveValue("84.50");
    await expect(form.getByLabel("Paid to")).toHaveValue("Sample Feed Store");
    await expect(form.getByLabel("Day")).toHaveValue("2026-01-15");
    await expect(form.getByLabel("Category").locator("option:checked")).toHaveText(/feed/i);
    await checkA11y(page, "money-receipt");
    await shot(page, "money-receipt");
    expect(await sql(`select 1 from horsegpt.expenses where created_by = $1`, [me])).toHaveLength(0);
  } finally {
    await readSwitch(false);
  }
});
