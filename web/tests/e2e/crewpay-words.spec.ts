import { expect, test } from "@playwright/test";
import { sql } from "./helpers";
import { another, aTeen, joinTeam, linkParent, look, newBarn, newMember, newWorker, unfold } from "./crewpay-helpers";

// CrewPay: what an under-18 worker may read, what their parent reads, and a new first day of the work week. Runs against a local Supabase with every migration.

const HELD = "You're under 18, so what they typed for you isn't shown here";

test("typed words reach an under-18 only with a parent linked, and the parent reads the same ones", async ({ page, browser }) => {
  const me = await newMember(page, "crewteen"), barn = await newBarn(me, "Sample Teen Barn"), teen = await aTeen(browser, "crewkid"), at = `?book=b-${barn}`;
  await joinTeam(barn, teen.id);
  const id = await newWorker(me, { name: "Sample Terry", barn, user: teen.id, rate: 1500 });
  await sql(`insert into horsegpt.crew_setup (created_by, barn_id, work_state, work_kind) values ($1, $2, 'TX', 'other')`, [me, barn]);
  await sql(`insert into horsegpt.crew_terms (crew_id, created_by, student, under_18) values ($1, $2, true, true)`, [id, me]);
  await sql(`insert into horsegpt.money_work (crew_id, created_by, worked_on, qty, rate_cents) values ($1, $2, current_date - 2, 4, 1500)`, [id, me]);

  // Nobody is linked yet: the send is refused, and the pay reason stays off the teen's page.
  await page.goto(`/crew/people/${id}${at}`);
  const write = await unfold(page, "Write an agreement");
  await write.getByLabel("What they do").fill("Feed the sample ponies.");
  await write.getByLabel("Parent's name").fill("Sample Parent");
  await write.getByRole("button", { name: "Save agreement" }).click();
  await page.getByRole("button", { name: "Send it to them" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "They are under 18." })).toContainText("once they follow you and a parent is linked");
  await look(page, "crew-person-teen-refused");
  await page.goto(`/crew/pay-run${at}`);
  await page.getByRole("button", { name: "Work out the pay" }).click();
  const adjust = await unfold(page, "Add money or take some off");
  await adjust.getByLabel("Add money ($)").fill("5");
  await adjust.getByLabel("What it's for").fill("Sample thank you");
  await adjust.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("$65").first()).toBeVisible();
  await page.getByRole("button", { name: "Approve this pay run" }).click();
  await expect(page.getByText("Approved, not paid yet")).toBeVisible();
  await teen.page.reload();
  await expect(teen.page.getByText("$65").first()).toBeVisible();
  await expect(teen.page.getByText(HELD)).toBeVisible();
  await expect(teen.page.getByText("Sample thank you")).toHaveCount(0);
  await expect(teen.page.getByText("Feed the sample ponies.")).toHaveCount(0);
  await look(teen.page, "crew-mine-held");

  // A parent is linked and the teen follows the owner: the words go out, and both read them.
  const parent = await another(browser, "crewpar");
  await linkParent(parent.id, teen.id);
  await sql(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'member', $2)`, [teen.id, me]);
  await page.goto(`/crew/people/${id}${at}`);
  await page.getByRole("button", { name: "Send it to them" }).click();
  await expect(page.getByText("Waiting for their yes")).toBeVisible();
  await teen.page.reload();
  await expect(teen.page.getByText("Feed the sample ponies.")).toBeVisible();
  await expect(teen.page.getByText("a parent signs this one on paper")).toBeVisible();
  await expect(teen.page.getByText("Sample thank you")).toBeVisible();
  await expect(teen.page.getByText(HELD)).toHaveCount(0);
  await look(teen.page, "crew-mine-teen");
  await parent.page.goto(`/parent/${teen.id}`);
  await parent.page.getByRole("navigation", { name: "Show" }).getByRole("link", { name: "Jobs", exact: true }).click();
  await expect(parent.page).toHaveURL(/show=crew/);
  const line = (kind: string) => parent.page.locator("main li").filter({ hasText: kind });
  await expect(line("Work agreement")).toContainText("Sample Teen Barn: Feed the sample ponies.");
  await expect(teen.page.getByText("Waiting for a parent to sign")).toBeVisible();
  await expect(line("Pay from a job")).toContainText("$65.00 for 4 hours");
  await expect(line("Pay from a job")).toContainText("Sample thank you");
  await look(parent.page, "parent-jobs");

  // Taken back from the teen, it stays for the parent.
  await page.getByRole("button", { name: "Take it back to change it" }).click();
  await expect(page.getByRole("button", { name: "Send it to them" })).toBeVisible();
  await teen.page.reload();
  await expect(teen.page.getByText("Feed the sample ponies.")).toHaveCount(0);
  await parent.page.reload();
  await expect(line("Work agreement")).toContainText("(changed or taken back since): Feed the sample ponies.");
  await parent.close();
  await teen.close();
});

test("an offer to an under-18 waits for a parent too", async ({ page, browser }) => {
  const me = await newMember(page, "crewyoff"), teen = await aTeen(browser, "crewkido");
  const [a] = await sql<{ id: string }>(`insert into horsegpt.crew_applicants (created_by, user_id, name) values ($1, $2, 'Sample Terry') returning id`, [me, teen.id]);
  await sql(`insert into horsegpt.crew_offers (applicant_id, created_by, title, rate_cents) values ($1, $2, 'Pony feeder', 1500)`, [a.id, me]);
  await page.goto(`/crew/hiring/${a.id}`);
  await page.getByRole("button", { name: "Send the offer" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "They are under 18." })).toContainText("talk to a parent");
  await teen.page.reload();
  await expect(teen.page.getByRole("heading", { name: "Nothing here yet" })).toBeVisible();
  await teen.close();
});

test("a new first day of the work week counts from a later week, and nothing is paid twice", async ({ page }) => {
  const me = await newMember(page, "crewweek"), id = await newWorker(me, { name: "Sample Wes Week" });
  await sql(`insert into horsegpt.crew_setup (created_by, work_state, work_kind) values ($1, 'TX', 'other')`, [me]);
  const work = (from: string) => sql(`insert into horsegpt.money_work (crew_id, created_by, worked_on, qty, rate_cents) select $1, $2, (${from})::date + d, 10, 2000 from generate_series(0, 4) d`, [id, me]);
  const payOut = async () => {
    await page.getByRole("button", { name: "Approve this pay run" }).click();
    await page.getByRole("button", { name: "Mark it paid" }).click();
    await expect(page.getByRole("heading", { name: "Paid before" })).toBeVisible();
  };
  // Five days of ten hours, three weeks back, paid with the week starting on Sunday.
  await work("current_date - extract(dow from current_date)::int - 20");
  await page.goto("/crew/pay-run");
  await page.getByRole("button", { name: "Work out the pay" }).click();
  await expect(page.getByText("$1,100").first()).toBeVisible();
  await payOut();

  await page.goto("/crew");
  await (await unfold(page, "week starts Sunday")).getByLabel("Work week starts on").selectOption({ label: "Monday" });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const box = await unfold(page, "week starts Monday");
  await expect(box.getByText(/^Monday counts from .*\. Weeks before that start on Sunday\.$/)).toBeVisible();
  await look(page, "crew-home-new-week");
  await page.goto("/crew/pay-run");
  await page.getByRole("button", { name: "Work out the pay" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nobody has unpaid work" })).toBeVisible();

  // Two weeks go by. The days from the last Sunday week into the first Monday week are counted both ways.
  await sql(`update horsegpt.crew_setup set week_changes = jsonb_set(week_changes, '{1,from}', to_jsonb((week_changes -> 1 ->> 'from')::date - 14)) where created_by = $1`, [me]);
  await work(`(select (week_changes -> 1 ->> 'from')::date - 1 from horsegpt.crew_setup where created_by = '${me}')`);
  await page.goto("/crew/pay-run");
  await page.getByRole("button", { name: "Work out the pay" }).click();
  await expect(page.getByText("$1,100").first()).toBeVisible();
  const weeks = await unfold(page, "Week by week");
  await expect(weeks.getByText("Your work week starts on a new day here.")).toBeVisible();
  await expect(weeks.getByText(/^Week of .*, through /)).toHaveCount(1);
  await look(page, "crew-pay-run-new-week");
});
