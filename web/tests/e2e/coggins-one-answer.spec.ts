import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// One horse, one Coggins answer: event check-in and every health page say the same about it.
// A newer test still at the lab means not ready, whatever was on file before it.
test.setTimeout(120_000);

const HORSES = [
  { name: "Sample Pepper", before: "Negative", back: "201", says: "At the lab", passport: "No negative result saved" },
  { name: "Sample Tuff", before: "Positive", back: "202", says: "Positive test", passport: "Positive, call your vet" },
] as const;
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });

test("a newer test still at the lab: no page calls the horse ready", async ({ page }) => {
  const email = await signUpMember(page, "cogone");
  const [{ id: me }] = await sql<{ id: string }>("select id from auth.users where email = lower($1)", [email]);
  const asMe = `select set_config('request.jwt.claims', '{"sub":"${me}","role":"authenticated"}', true);`;
  const event = randomUUID(), cls = randomUUID(), ids: string[] = [];
  await sql(`begin; ${asMe} insert into horsegpt.producer_applications (user_id, org_name, status) values ('${me}', 'Sample Producer', 'pending'); commit;`);
  await sql("update horsegpt.producer_applications set status = 'approved', reviewed_at = now() where user_id = $1", [me]);
  await sql(`begin; ${asMe} insert into horsegpt.events (id, owner_id, name, slug, starts_on, status) values ('${event}', '${me}', 'Sample Show', 'one-${event}', current_date, 'published');
    insert into horsegpt.classes (id, event_id, name) values ('${cls}', '${event}', 'Sample Class'); commit;`);
  for (const h of HORSES) {
    const id = randomUUID(); ids.push(id);
    await sql("insert into horsegpt.animals (id, owner_id, name, sex) values ($1, $2, $3, 'mare')", [id, me, h.name]);
    for (const [result, ago] of [[h.before, 90], ["Waiting on the lab", 5]] as const)
      await sql("insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, expires_on, details, created_by) values ($1, 'travel', 'coggins', current_date - $2::int, current_date - $2::int + 365, $3, $4)", [id, ago, JSON.stringify({ result }), me]);
    await sql(`begin; ${asMe} insert into horsegpt.entries (event_id, class_id, entrant_id, animal_id, horse_name, rider_name, back_number, status) values ('${event}', '${cls}', '${me}', '${id}', '${h.name}', 'Sample Rider', '${h.back}', 'entered'); commit;`);
  }

  await page.goto(`/producer/events/${event}/checkin`);
  await expect(page.getByTestId("gate-papers")).toContainText("2 entered horses have no current negative Coggins on file");
  await page.goto(`/events/one-${event}#papers`);
  for (const h of HORSES) await expect(page.getByRole("listitem", { name: `Papers for ${h.name}` })).toContainText("Coggins test: Not ready.");

  await page.goto("/health/shots");
  await expect(page.locator("main").getByText("At the lab", { exact: true }).first()).toBeVisible();
  await expect(page.locator("main").getByText("Positive", { exact: true }).first()).toBeVisible();
  await expect(page.locator("main").getByText(/good until|days left/)).toHaveCount(0);
  await shot(page, "shots");
  await page.goto("/health/papers");
  for (const h of HORSES) await expect(page.locator("main").getByText(h.says, { exact: true }).first()).toBeVisible();
  await expect(page.locator("main").getByText("Good", { exact: true })).toHaveCount(0);
  await checkA11y(page, "papers at the lab");
  await shot(page, "papers");

  for (const [i, h] of HORSES.entries()) {
    await page.goto(`/health/papers/${ids[i]}`);
    await expect(page.locator("main").getByText(h.says, { exact: true })).toBeVisible();
    await shot(page, `gate-${i}`);
    const [{ id: trip }] = await sql<{ id: string }>("insert into horsegpt.trips (created_by, title, leave_on, animal_ids) values ($1, 'Sample trip', current_date + 10, $2::uuid[]) returning id", [me, [ids[i]]]);
    await page.goto(`/travel/trips/${trip}`);
    await expect(page.getByText(h.says, { exact: true })).toBeVisible();
    await shot(page, `trip-${i}`);
    await page.goto(`/horses/a-${ids[i]}/passport`);
    await expect(page.getByTestId("paper-states").getByRole("listitem").filter({ hasText: "Coggins" })).toContainText(h.passport);
    await page.goto(`/horses/a-${ids[i]}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("Papers current")).toHaveCount(0);
    const [{ token }] = await sql<{ token: string }>("insert into horsegpt.horse_cards (animal_id, label, parts, ends_on, created_by) values ($1, 'Sample show', '{papers}', current_date + 5, $2) returning token", [ids[i], me]);
    await page.goto(`/card/${token}`);
    await expect(page.getByText("Nothing to show.")).toBeVisible();
  }
});
