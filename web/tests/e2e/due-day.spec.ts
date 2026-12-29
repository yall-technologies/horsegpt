import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { signUpMember, sql } from "./helpers";

// A shot saved on a clock east of the viewer's (this browser is on Chicago time) is due the same day on every screen.
test.setTimeout(120_000);
const TODAY = "(now() at time zone 'America/Chicago')::date";

test("a due date saved in another time zone shows the record's own day everywhere", async ({ page }) => {
  const email = await signUpMember(page, "dueday");
  const [{ id: me }] = await sql<{ id: string }>("select id from auth.users where email = lower($1)", [email]);
  const asMe = `select set_config('request.jwt.claims', '{"sub":"${me}","role":"authenticated"}', true);`;
  const horse = randomUUID();
  await sql("insert into horsegpt.animals (id, owner_id, name, sex) values ($1, $2, 'Sample Clover', 'mare')", [horse, me]);
  // Two shots due the same day, one saved in New York and one with no zone given (UTC), and one due today.
  for (const [name, tz, days] of [["Sample East shot", "America/New_York", 20], ["Sample UTC shot", "UTC", 20], ["Sample Today shot", "America/New_York", 0]] as const)
    await sql(`begin; ${asMe} select horsegpt.care_record_add(p_animal => '${horse}', p_area => 'vaccines', p_kind => 'vaccine', p_occurred_on => ${TODAY} - 7,
      p_details => '{"product":"${name}"}'::jsonb, p_title => '${name}', p_next_due_on => ${TODAY} + ${days}, p_tz => '${tz}'); commit;`);
  const [day] = await sql<{ due: string; early: string; ymd: string; today: string }>(`select to_char(${TODAY} + 20, 'Mon FMDD, YYYY') as due,
    to_char(${TODAY} + 19, 'Mon FMDD, YYYY') as early, to_char(${TODAY} + 20, 'YYYY-MM-DD') as ymd, to_char(${TODAY}, 'YYYY-MM-DD') as today`);
  const main = page.locator("main"), seen = (text: string | RegExp) => main.getByText(text).filter({ visible: true }).first();

  await page.goto(`/care/${horse}?tab=vaccines`);
  await expect(seen("Sample East shot")).toBeVisible();
  expect(await main.innerText()).not.toContain(day.early);
  await expect(seen(day.due)).toBeVisible();
  await expect(main.getByText(/overdue/)).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("care.png"), fullPage: true });

  await page.goto(`/calendar?view=list&d=${day.ymd}`);
  for (const name of [/Sample East shot/, /Sample UTC shot/]) await expect(seen(name)).toBeVisible();

  // Moving one lands on the next day, in the zone it was saved in.
  await page.goto(`/calendar?view=list&d=${day.today}`);
  await main.getByRole("button", { name: /^Move to .*Sample Today shot/ }).click();
  await expect.poll(async () => (await sql<{ ok: boolean }>(`select (o.moved_to at time zone e.tz)::date = ${TODAY} + 1 as ok from horsegpt.calendar_occurrences o
    join horsegpt.calendar_events e on e.id = o.event_id where e.animal_id = $1`, [horse]))[0]?.ok).toBe(true);
  await page.goto(`/care/${horse}?tab=vaccines`);
  await expect(seen("Tomorrow")).toBeVisible();
});
