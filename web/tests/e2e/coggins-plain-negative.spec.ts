import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// The screens that tell a member whether a horse's Coggins is good: only a plain negative on the newest paper is.
// Every other horse gets the reason and, where there is one, the next step.
test.setTimeout(120_000);

const HORSES = [
  { name: "Sample Pepper", papers: [["Negative", 20]] },
  { name: "Sample Dusty", papers: [[null, 20]] },
  { name: "Sample Tuff", papers: [["Positive", 20]] },
  { name: "Sample Bell", papers: [["Negative", 90], [null, 20]] },
] as const;
type Name = (typeof HORSES)[number]["name"];

async function seed(page: Page) {
  const email = await signUpMember(page, "cogplain");
  const [{ id: me }] = await sql<{ id: string }>("select id from auth.users where email = lower($1)", [email]);
  const ids = {} as Record<Name, string>;
  for (const h of HORSES) {
    const [{ id }] = await sql<{ id: string }>("insert into horsegpt.animals (owner_id, name, sex) values ($1, $2, 'mare') returning id", [me, h.name]);
    ids[h.name] = id;
    for (const [result, ago] of h.papers) {
      await sql(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, expires_on, details, created_by) values ($1, 'travel', 'coggins', current_date - $2::int, current_date - $2::int + 365, $3, $4)`,
        [id, ago, JSON.stringify(result ? { result } : {}), me]);
    }
  }
  return { me, ids };
}
const OPEN_WORDS = "Negative sample 7"; // not on the list of plain negatives
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });

test("event page: papers check", async ({ page }) => {
  const { me } = await seed(page);
  const slug = `cog-${randomUUID()}`;
  const asMe = `begin; select set_config('request.jwt.claims', '{"sub":"${me}","role":"authenticated"}', true);`;
  await sql(`${asMe} insert into horsegpt.producer_applications (user_id, org_name, status) values ('${me}', 'Sample Producer', 'pending'); commit;`);
  await sql("update horsegpt.producer_applications set status = 'approved', reviewed_at = now() where user_id = $1", [me]);
  await sql(`${asMe} insert into horsegpt.events (owner_id, name, slug, starts_on, status) values ('${me}', 'Sample Show', '${slug}', current_date + 10, 'published'); commit;`);
  await page.goto(`/events/${slug}#papers`);
  const horse = (name: Name) => page.getByRole("listitem", { name: `Papers for ${name}` });
  await expect(horse("Sample Pepper")).toContainText("Coggins test: Good. Tested");
  for (const name of ["Sample Dusty", "Sample Bell"] as const) {
    await expect(horse(name)).toContainText("Coggins test: Not ready. The newest one has no negative result saved");
    await expect(horse(name).getByRole("link", { name: `Add the Coggins result for ${name}` })).toBeVisible();
  }
  await expect(horse("Sample Tuff")).toContainText("Coggins test: Not good. The newest one is positive. Call your vet now");
  await expect(horse("Sample Tuff").getByRole("link", { name: /Coggins result/ })).toHaveCount(0);
  await checkA11y(page, "event papers");
  await shot(page, "event-papers");
});

test("trip page: papers check, and adding the result makes it good", async ({ page }) => {
  const { me, ids } = await seed(page);
  const [{ id: trip }] = await sql<{ id: string }>("insert into horsegpt.trips (created_by, title, leave_on, animal_ids) values ($1, 'Sample trip', current_date + 10, $2::uuid[]) returning id", [me, [ids["Sample Dusty"]]]);
  await page.goto(`/travel/trips/${trip}`);
  await expect(page.getByText("No negative result", { exact: true })).toBeVisible();
  await expect(page.getByText("so it doesn't count yet")).toBeVisible();
  await checkA11y(page, "trip papers");
  await shot(page, "trip-no-result");
  await page.getByRole("link", { name: "Add the Coggins result" }).click();
  await expect(page.getByRole("heading", { name: "Scan Sample Dusty's Coggins" })).toBeVisible();

  await sql("update horsegpt.trips set animal_ids = $2::uuid[] where id = $1", [trip, [ids["Sample Tuff"]]]);
  await page.goto(`/travel/trips/${trip}`);
  await expect(page.getByText("Positive test", { exact: true })).toBeVisible();
  await expect(page.getByText("Call your vet now")).toBeVisible();
  await shot(page, "trip-positive");

  await sql(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, details, created_by) values ($1, 'travel', 'coggins', current_date - 20, '{"result":"negative"}', $2)`, [ids["Sample Dusty"], me]);
  await sql("update horsegpt.trips set animal_ids = $2::uuid[] where id = $1", [trip, [ids["Sample Dusty"]]]);
  await page.goto(`/travel/trips/${trip}`);
  await expect(page.getByText(/^Tested .*, good until /).first()).toBeVisible();
  await expect(page.getByText(/^No negative result/)).toHaveCount(0);
});

test("horse passport: papers line", async ({ page }) => {
  const { ids } = await seed(page);
  const WORDS: Record<Name, string> = {
    "Sample Pepper": "Current", "Sample Dusty": "No negative result saved", "Sample Tuff": "Positive, call your vet", "Sample Bell": "No negative result saved",
  };
  for (const { name } of HORSES) {
    await page.goto(`/horses/a-${ids[name]}/passport`);
    await expect(page.getByTestId("paper-states").getByRole("listitem").filter({ hasText: "Coggins" })).toContainText(WORDS[name]);
    if (name === "Sample Dusty") await shot(page, "passport-no-result");
  }
});

test("shots page: Coggins line", async ({ page }) => {
  await seed(page);
  await page.goto("/health/shots");
  const main = page.locator("main");
  await expect(main.getByText("No negative result", { exact: true })).toHaveCount(2);
  await expect(main.getByText("Positive", { exact: true })).toHaveCount(1);
  await expect(main.getByText(/good until/)).toHaveCount(1);
  await expect(main.getByText(/days left/)).toHaveCount(1);
  await checkA11y(page, "shots");
  await shot(page, "shots");
});

// The care form takes one of the lab's answers, never typed words. A record saved before that can hold any words: they read the same everywhere, not good.
test("a result typed in the care form counts only when it is plainly negative", async ({ page }) => {
  const email = await signUpMember(page, "cogtyped");
  const [{ id: me }] = await sql<{ id: string }>("select id from auth.users where email = lower($1)", [email]);
  const add = async (name: string, typed: string) => {
    const [{ id }] = await sql<{ id: string }>("insert into horsegpt.animals (owner_id, name, sex) values ($1, $2, 'mare') returning id", [me, name]);
    await page.goto("/areas/travel?add=coggins");
    await page.getByLabel("Horse", { exact: true }).selectOption(id);
    await page.getByLabel("Result", { exact: true }).selectOption("Negative");
    await page.getByRole("button", { name: "Save record" }).click();
    await expect.poll(async () => (await sql("select 1 from horsegpt.care_records where animal_id = $1 and kind = 'coggins'", [id])).length).toBe(1);
    if (typed !== "Negative") await sql("update horsegpt.care_records set details = jsonb_set(details, '{result}', to_jsonb($2::text)) where animal_id = $1 and kind = 'coggins'", [id, typed]);
    await expect.poll(async () => (await sql<{ said: string }>("select details->>'result' said from horsegpt.care_records where animal_id = $1 and kind = 'coggins'", [id])).map((r) => r.said)).toEqual([typed]);
    return id;
  };
  const open = await add("Sample Dusty", OPEN_WORDS), plain = await add("Sample Pepper", "Negative");
  const claims = `select set_config('request.jwt.claims', '{"sub":"${me}","role":"authenticated"}', true);`;
  const event = randomUUID(), cls = randomUUID();
  await sql(`begin; ${claims} insert into horsegpt.producer_applications (user_id, org_name, status) values ('${me}', 'Sample Producer', 'pending'); commit;`);
  await sql("update horsegpt.producer_applications set status = 'approved', reviewed_at = now() where user_id = $1", [me]);
  const entry = (id: string, name: string, back: string) => `insert into horsegpt.entries (event_id, class_id, entrant_id, animal_id, horse_name, rider_name, back_number, status) values ('${event}', '${cls}', '${me}', '${id}', '${name}', 'Sample Rider', '${back}', 'entered');`;
  await sql(`begin; ${claims}
    insert into horsegpt.events (id, owner_id, name, slug, starts_on, status) values ('${event}', '${me}', 'Sample Show', 'cogt-${event}', current_date, 'published');
    insert into horsegpt.classes (id, event_id, name) values ('${cls}', '${event}', 'Sample Class');
    ${entry(open, "Sample Dusty", "401")} ${entry(plain, "Sample Pepper", "402")} commit;`);

  await page.goto(`/events/cogt-${event}#papers`);
  await expect(page.getByRole("listitem", { name: "Papers for Sample Dusty" })).toContainText("Coggins test: Not ready.");
  await expect(page.getByRole("listitem", { name: "Papers for Sample Pepper" })).toContainText("Coggins test: Good.");

  const [{ id: trip }] = await sql<{ id: string }>("insert into horsegpt.trips (created_by, title, leave_on, animal_ids) values ($1, 'Sample trip', current_date + 10, $2::uuid[]) returning id", [me, [open]]);
  await page.goto(`/travel/trips/${trip}`);
  await expect(page.getByText("No negative result", { exact: true })).toBeVisible();

  for (const [id, words] of [[open, "No negative result saved"], [plain, "Current"]] as const) { // the care form saves no end date, so a Coggins counts for a year, as on the health pages
    await page.goto(`/horses/a-${id}/passport`);
    await expect(page.getByTestId("paper-states").getByRole("listitem").filter({ hasText: "Coggins" })).toContainText(words);
  }
  await page.goto("/health/shots");
  await expect(page.locator("main").getByText("No negative result", { exact: true })).toHaveCount(1);
  await expect(page.locator("main").getByText(/good until/)).toHaveCount(1);

  await page.goto(`/producer/events/${event}/checkin`);
  for (const [back, name, words] of [["401", "Sample Dusty", "no negative result on file: check papers"], ["402", "Sample Pepper", "Coggins good until"]] as const) {
    await page.getByLabel("Back number or entry code").fill(back);
    await page.getByRole("button", { name: "Check in" }).click();
    await expect(page.getByRole("status").filter({ hasText: `on ${name}` })).toContainText(words);
  }
});
