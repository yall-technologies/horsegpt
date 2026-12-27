import { expect, test } from "@playwright/test";
import { sql } from "./helpers";
import { another, joinTeam, look, newBarn, newMember, newWorker, openBox, unfold } from "./crewpay-helpers";

// CrewPay: set-up, time cards, pay runs, the worker's own page, the Admin rules and the switch. Runs against a local Supabase with every migration.

/** Ten hours a day, Monday to Friday of last week, on the barn clock. */
const clockLastWeek = (barn: string, who: string) => sql(
  `insert into horsegpt.time_entries (barn_id, user_id, clock_in, clock_out)
   select $1, $2, d + interval '13 hours', d + interval '23 hours' from generate_series(1, 5) n, lateral (select (current_date - extract(dow from current_date)::int - 7 + n)::timestamp at time zone 'UTC' d) x`, [barn, who]);

test("clocked hours become a pay run with overtime, and the worker sees the same sums", async ({ page, browser }) => {
  const me = await newMember(page, "crewrun"), barn = await newBarn(me, "Sample Pay Barn"), jo = await another(browser, "crewhand"), at = `?book=b-${barn}`;
  await joinTeam(barn, jo.id);
  const id = await newWorker(me, { name: "Sample Jo Hand", barn, user: jo.id });
  await clockLastWeek(barn, jo.id);

  await page.goto(`/crew${at}`);
  await expect(page.getByRole("heading", { name: "Where does your crew work?" })).toBeVisible();
  await page.getByLabel("State the work is done in").selectOption("TX");
  await page.getByLabel("Kind of work").selectOption("other");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("summary", { hasText: "Texas" })).toBeVisible();
  await look(page, "crew-home");

  await jo.page.goto("/crew/mine");
  await expect(jo.page.getByText("50 clocked hours are waiting for a yes")).toBeVisible();
  await page.goto(`/crew/hours${at}`);
  await expect(page.getByRole("checkbox")).toHaveCount(5);
  await look(page, "crew-hours");
  await page.getByRole("button", { name: "Say yes to the ticked hours" }).click();
  await expect(page.getByText("You said yes")).toHaveCount(5);
  await page.getByRole("button", { name: /^Take back your yes/ }).first().click();
  await expect(page.getByRole("checkbox")).toHaveCount(1);
  await page.getByRole("button", { name: "Say yes to the ticked hours" }).click();
  await expect(page.getByText("You said yes")).toHaveCount(5);

  await page.goto(`/crew/pay-run${at}`);
  await page.getByRole("button", { name: "Work out the pay" }).click();
  await expect(page.getByText("$1,100").first()).toBeVisible();
  await expect(page.getByText("Extra for overtime")).toBeVisible();
  const adjust = await unfold(page, "Add money or take some off");
  await adjust.getByLabel("Add money ($)").fill("25");
  await adjust.getByRole("button", { name: "Save" }).click();
  await expect(adjust.getByRole("alert")).toHaveText("Type what it's for. The worker reads it.");
  await adjust.getByLabel("Add money ($)").fill("25");
  await adjust.getByLabel("What it's for").fill("Gas money");
  await adjust.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("$1,125").first()).toBeVisible();
  await unfold(page, "Week by week");
  await expect(page.getByText("Federal rule: time and a half after 40 hours in a week.")).toBeVisible();
  await look(page, "crew-pay-run");
  await page.getByRole("button", { name: "Approve this pay run" }).click();
  await expect(page.getByText("Approved, not paid yet")).toBeVisible();
  await page.getByLabel("How you paid").selectOption("cash");
  await page.getByRole("button", { name: "Mark it paid" }).click();
  await expect(page.getByRole("heading", { name: "Paid before" })).toBeVisible();
  const [money] = await sql<{ n: string; cents: string }>(`select count(*) n, sum(amount_cents) cents from horsegpt.crewpay_runs where crew_id = $1 and paid_how = 'cash'`, [id]);
  expect([Number(money.n), Number(money.cents)]).toEqual([1, 112500]);

  await page.getByRole("button", { name: "Work out the pay" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nobody has unpaid work" })).toBeVisible();
  await page.locator("#past").getByRole("link").first().click();
  await expect(page.getByText("$1,125").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark it paid" })).toHaveCount(0);
  await jo.page.reload();
  await expect(jo.page.getByText("$1,125")).toBeVisible();
  await expect(jo.page.getByText("Gas money")).toBeVisible();
  await look(jo.page, "crew-mine-paid");
  await jo.page.goto(`/crew${at}`);
  await expect(jo.page.getByText("Sample Jo Hand")).toHaveCount(0);
  await jo.close();
});

test("fix a wrong clock time, and an empty crew says what to do", async ({ page, browser }) => {
  const me = await newMember(page, "crewfix");
  await page.goto("/crew");
  await expect(page.getByRole("heading", { name: "Nobody on your crew yet" })).toBeVisible();
  await expect(page.getByText(/legal/i).first()).toBeVisible();
  await look(page, "crew-home-empty");
  await page.goto("/crew/hours");
  await expect(page.getByRole("heading", { name: "The clock belongs to a barn" })).toBeVisible();
  const barn = await newBarn(me, "Sample Fix Barn"), al = await another(browser, "crewlate");
  await joinTeam(barn, al.id);
  await newWorker(me, { name: "Sample Al Late", barn, user: al.id });
  await sql(`insert into horsegpt.time_entries (barn_id, user_id, clock_in) values ($1, $2, date_trunc('day', now()) - interval '2 days' + interval '14 hours')`, [barn, al.id]);
  await page.goto(`/crew/hours?book=b-${barn}`);
  const fix = await unfold(page, "They forgot to clock out");
  await fix.getByLabel("Time they started").fill("08:00");
  await fix.getByLabel("Time they stopped").fill("07:00");
  await fix.getByRole("button", { name: "Save the times" }).click();
  await expect(fix.getByRole("alert")).toContainText("The end has to come after the start");
  await fix.getByLabel("Time they started").fill("08:00");
  await fix.getByLabel("Time they stopped").fill("12:30");
  await fix.getByRole("button", { name: "Save the times" }).click();
  await expect(page.getByText("4.5 hours").first()).toBeVisible();
  await expect(page.getByText(/^Clocked as .*, never clocked out\. The times were changed since\.$/)).toBeVisible();
  const again = await unfold(page, "Fix the times");
  await again.getByRole("button", { name: "Save the times" }).click();
  await expect(again.getByRole("alert")).toHaveText("Those are the times it already has.");
  await look(page, "crew-hours-fixed");
  await al.page.goto("/crew/mine");
  const changed = await unfold(al.page, "Clock times they changed");
  await expect(changed.getByText(/^Now: .*, 8:00.AM to 12:30.PM$/)).toBeVisible();
  await expect(changed.getByText(/^Before: .* and not clocked out$/)).toBeVisible();
  await look(al.page, "crew-mine-fixed");
  const [told] = await sql<{ body: string }>(`select body from horsegpt.notifications where user_id = $1 and kind = 'crew_hours_fixed'`, [al.id]);
  expect(told.body).toMatch(/^Before: .*, not clocked out\. Now: .* 8:00 AM to .* 12:30 PM\./);
  await al.close();
});

test("an admin changes an overtime rule with a reason, and nobody else can open that page", async ({ page }) => {
  const me = await newMember(page, "crewadm");
  await page.goto("/admin/crew-pay");
  await expect(page.getByRole("heading", { name: "Overtime rules" })).toHaveCount(0);
  await sql("insert into horsegpt.admins (user_id, role) values ($1, 'owner') on conflict (user_id) do update set role = 'owner'", [me]);
  const before = (await sql(`select note from horsegpt.crew_pay_rules where state = 'MD'`))[0].note;
  try {
    await page.goto("/admin/crew-pay");
    const md = page.locator("#rules li").filter({ has: page.getByRole("heading", { name: /^Maryland/ }) });
    await openBox(md.locator("details"));
    await md.getByLabel("Note").fill("Checked again by the test");
    await md.getByLabel(/^Reason/).fill("Click test of the rule list");
    await md.getByRole("button", { name: "Save rule" }).click();
    await expect(md.getByText("Checked again by the test")).toBeVisible();
    await look(page, "admin-crew-pay");
    const us = page.locator("#rules li").filter({ has: page.getByRole("heading", { name: /^Federal.*Other/ }) });
    await openBox(us.locator("details"));
    await us.getByLabel("On", { exact: true }).uncheck();
    await us.getByLabel(/^Reason/).fill("Click test: this must be refused");
    await us.getByRole("button", { name: "Save rule" }).click();
    await expect(us.getByRole("alert")).toContainText("The federal rule stays on");
    const kind = page.locator("#papers li").filter({ has: page.getByRole("heading", { name: "Emergency contact" }) });
    await openBox(kind.locator("details"));
    await kind.getByLabel(/^Reason/).fill("Click test of the paper list");
    await kind.getByRole("button", { name: "Save paper" }).click();
    await expect(kind.getByText("Saved.")).toBeVisible();
  } finally {
    await sql("update horsegpt.crew_pay_rules set note = $1 where state = 'MD'", [before]);
    await sql("delete from horsegpt.admins where user_id = $1", [me]);
  }
});

test("CrewPay switched off says so on every screen", async ({ page }) => {
  await newMember(page, "crewoff");
  await sql("update horsegpt.feature_flags set enabled = false where key = 'app_crewpay'");
  try {
    for (const path of ["/crew", "/crew/hiring", "/crew/hours", "/crew/pay-run", "/crew/papers", "/crew/housing", "/crew/mine"])
      await expect(async () => { await page.goto(path); await expect(page.getByText(/CrewPay is (turned|switched) off|CrewPay.*off/i).first()).toBeVisible({ timeout: 3000 }); }).toPass({ timeout: 60_000 });
  } finally { await sql("update horsegpt.feature_flags set enabled = true where key = 'app_crewpay'"); }
});
