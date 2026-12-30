import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

const HORSES = [
  { name: "Sample Pepper", details: { result: "Negative" }, back: "101", says: /Coggins good until .*\.$/ },
  { name: "Sample Tuff", details: { result: "Positive" }, back: "102", says: /came back positive: keep this horse away/ },
  { name: "Sample Dusty", details: {}, back: "103", says: /no negative result on file: check papers/ },
];

/** A show today with three entered horses, set up as its own producer. */
async function seedShow(me: string) {
  const event = randomUUID(), cls = randomUUID();
  const rows = HORSES.map((h) => {
    const id = randomUUID();
    return `insert into horsegpt.animals (id, owner_id, name, sex) values ('${id}', '${me}', '${h.name}', 'mare');
      insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, details, created_by) values ('${id}', 'travel', 'coggins', current_date - 5, '${JSON.stringify(h.details)}', '${me}');
      insert into horsegpt.entries (event_id, class_id, entrant_id, animal_id, horse_name, rider_name, back_number, status) values ('${event}', '${cls}', '${me}', '${id}', '${h.name}', 'Sample Rider', '${h.back}', 'entered');`;
  });
  await sql(`begin;
    select set_config('request.jwt.claims', '{"sub":"${me}","role":"authenticated"}', true);
    insert into horsegpt.producer_applications (user_id, org_name, status) values ('${me}', 'Sample Producer', 'pending');
    commit;`);
  await sql("update horsegpt.producer_applications set status = 'approved', reviewed_at = now() where user_id = $1", [me]);
  await sql(`begin;
    select set_config('request.jwt.claims', '{"sub":"${me}","role":"authenticated"}', true);
    insert into horsegpt.events (id, owner_id, name, slug, starts_on, status) values ('${event}', '${me}', 'Sample Show', 'gate-${event}', current_date, 'published');
    insert into horsegpt.classes (id, event_id, name) values ('${cls}', '${event}', 'Sample Class');
    ${rows.join("\n")}
    commit;`);
  return event;
}

// The gate screen reads each entered horse's newest Coggins: the result first, then the date.
test("gate check-in: each horse's Coggins by its result and its date", async ({ page }) => {
  const email = await signUpMember(page, "gatep");
  const [{ id: me }] = await sql<{ id: string }>("select id from auth.users where email = lower($1)", [email]);
  const event = await seedShow(me);
  await page.goto(`/producer/events/${event}/checkin`);
  await expect(page.getByTestId("gate-papers")).toContainText("2 entered horses have no current negative Coggins on file");
  await page.getByText("Which horses").click();
  await expect(page.locator("details[open]").getByRole("listitem")).toHaveText(["Sample Dusty · Sample Rider", "Sample Tuff · Sample Rider"]);
  for (const h of HORSES) {
    await page.getByLabel("Back number or entry code").fill(h.back);
    await page.getByRole("button", { name: "Check in" }).click();
    await expect(page.getByRole("status").filter({ hasText: `on ${h.name}` })).toContainText(h.says);
  }
  await page.reload();
  await expect(page.getByText("Coggins came back positive")).toBeVisible();
  await checkA11y(page, "gate papers");
  if (process.env.LOOK) await page.screenshot({ path: `${process.env.LOOK}-${test.info().project.name}.png` });
});
