import { test, expect, type Browser, type Page } from "@playwright/test";
import { photo } from "./horse-photo";
import { checkA11y, pageAlert, signUpMember, sql } from "./helpers";

// My horses end to end: add a horse, photos, numbers, notes, history, a helper's photo, and following someone else's horse.
test.setTimeout(150_000);

async function member(browser: Browser, tag: string) {
  const page = await (await browser.newContext(test.info().project.use)).newPage();
  const email = await signUpMember(page, tag);
  const [u] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  return { page, id: u.id };
}
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });

test("add a horse, then fill its page", async ({ browser }) => {
  const { page, id: me } = await member(browser, "myhorse");
  await page.goto("/horses");
  await page.getByRole("link", { name: "Add your first horse" }).click();
  await checkA11y(page, "horse-new");
  await page.getByRole("button", { name: "Add horse" }).click();
  await expect(pageAlert(page)).toContainText("Type the horse's name");
  await page.getByLabel("Registered or show name").fill("Sample Copper Reed");
  await page.getByLabel("Barn or call name").fill("Dusty");
  await page.getByLabel("Exact foaling date").fill("2019-04-02");
  await page.getByLabel("Year foaled").fill("2018");
  await page.getByLabel("Ranch work").check();
  await page.getByLabel("Where it lives").fill("Sample Barn");
  await page.getByRole("button", { name: "Add horse" }).click();
  await expect(pageAlert(page)).toContainText("Make them match");
  await expect(page.getByLabel("Registered or show name")).toHaveValue("Sample Copper Reed");
  await page.getByLabel("Year foaled").fill("2019");
  await shot(page, "horse-new");
  await page.getByRole("button", { name: "Add horse" }).click();
  await expect(page.getByText("Added to your horses.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Sample Barn")).toBeVisible();
  await expect(page.getByText("Ranch work")).toBeVisible();
  const [h] = await sql<{ id: string; day: string; seen: string }>(`select id, foaled_on::text as day, audience as seen from horsegpt.animals where owner_id = $1`, [me]);
  expect(h.day).toBe("2019-04-02");
  expect(h.seen).toBe("public");
  const base = `/horses/a-${h.id}`;

  // The same horse again is refused.
  await page.goto("/horses/new");
  await page.getByLabel("Registered or show name").fill("sample copper reed");
  await page.getByRole("button", { name: "Add horse" }).click();
  await expect(pageAlert(page)).toContainText("already have a horse called Dusty");

  // Photos: two at once, the first is the main one, then the other is, then one goes.
  await page.goto(`${base}?tab=photos`, { waitUntil: "networkidle" });
  await page.getByTestId("gallery-input").setInputFiles([await photo(page, "tan"), await photo(page, "teal")]);
  await expect(page.getByText("2 photos added.")).toBeVisible({ timeout: 20_000 });
  const cards = page.getByTestId("photo-gallery").getByRole("listitem");
  await expect(cards).toHaveCount(2);
  await cards.nth(1).getByRole("button", { name: "Make main" }).click();
  await expect(page.getByText("That's the main photo now.")).toBeVisible();
  await cards.first().getByLabel("Caption").fill("Spring turnout");
  await cards.first().getByRole("button", { name: "Save caption" }).click();
  await expect(page.getByText("Caption saved.")).toBeVisible();
  await checkA11y(page, "horse-photos");
  await shot(page, "horse-photos");
  await cards.nth(1).getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("button", { name: "Yes, remove it" }).click();
  await expect(cards).toHaveCount(1);
  const [cover] = await sql<{ same: boolean; n: string }>(`select bool_and(p.path = a.photo_path and p.is_cover) as same, count(*)::text as n from horsegpt.animal_photos p join horsegpt.animals a on a.id = p.animal_id where a.id = $1`, [h.id]);
  expect(cover).toEqual({ same: true, n: "1" });

  // Numbers, papers owners and pedigree notes.
  await page.goto(base);
  await page.getByText("Add a number").click();
  await page.getByLabel("Number", { exact: true }).fill("X0123456");
  await page.getByRole("button", { name: "Add number" }).click();
  await expect(page.getByText("The number is on the horse.")).toBeVisible();
  await expect(page.getByText("X0123456")).toHaveCount(2); // the list, and Registration at the top
  await page.getByText("Add an owner from the papers").click();
  await page.getByLabel("Owner of record").fill("Sample Ranch");
  await page.getByLabel("Owner since").fill("2020-01-05");
  await page.getByRole("button", { name: "Add owner" }).click();
  await expect(page.getByTestId("paper-owners").getByText("Sample Ranch")).toBeVisible();
  await page.getByText("Add a pedigree note").click();
  await page.getByLabel("Note", { exact: true }).fill("Dam's line runs well in deep ground.");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByTestId("pedigree-notes").getByText("Dam's line runs well in deep ground.")).toBeVisible();
  await checkA11y(page, "horse-info-filled");
  await shot(page, "horse-info");

  // An emptied barn name stays empty, and history shows it.
  await page.goto(`${base}/edit`);
  await expect(page.getByLabel("Where it lives")).toHaveValue("Sample Barn");
  await page.getByLabel("Barn or call name").fill("");
  await page.getByLabel("Status").selectOption("for_sale");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/msg=edited/);
  await page.getByRole("link", { name: "Change history" }).click();
  await expect(page.getByTestId("horse-history")).toContainText("Dusty");
  await expect(page.getByTestId("horse-history")).toContainText("For sale");
  await checkA11y(page, "horse-history");
  await shot(page, "horse-history");
  await page.goto("/horses");
  await expect(page.getByRole("link", { name: "Add a horse" })).toBeVisible();
  await shot(page, "horses-list");
});

test("a helper with Can edit sets the main photo, and a member follows the horse", async ({ browser }) => {
  const [owner, helper, fan] = await Promise.all([member(browser, "mh-owner"), member(browser, "mh-help"), member(browser, "mh-fan")]);
  const [h] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, visibility, lives_at_text) values ($1, 'Sample Noble Grove', 'members', 'Sample Barn') returning id`, [owner.id]);
  await sql(`insert into horsegpt.horse_field_settings (animal_id, group_key, audience, set_by) values ($1, 'place', 'owner', $2)`, [h.id, owner.id]);
  await sql(`insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status, created_by) values ($1, $2, 'trainer', 'edit', 'active', $3)`, [h.id, helper.id, owner.id]);
  const base = `/horses/a-${h.id}`;

  await helper.page.goto(base, { waitUntil: "networkidle" });
  await helper.page.getByTestId("horse-photo-input").setInputFiles(await photo(helper.page, "maroon"));
  await expect(helper.page.getByText("Change photo")).toBeVisible({ timeout: 20_000 });
  const [cover] = await sql<{ by: string }>(`select uploaded_by as by from horsegpt.animal_photos where animal_id = $1 and is_cover`, [h.id]);
  expect(cover.by).toBe(helper.id);
  // The helper may not see where the horse lives, so saving other details must leave it alone.
  await helper.page.goto(`${base}/edit`);
  await expect(helper.page.getByLabel("Where it lives")).toHaveCount(0);
  await helper.page.getByLabel("Color", { exact: true }).fill("Bay");
  await helper.page.getByRole("button", { name: "Save changes" }).click();
  await expect(helper.page).toHaveURL(/msg=edited/);
  expect((await sql(`select color, lives_at_text from horsegpt.animals where id = $1`, [h.id]))[0]).toEqual({ color: "Bay", lives_at_text: "Sample Barn" });

  // An address with only the id opens the right page.
  await fan.page.goto(`/horses/${h.id}`);
  await expect(fan.page).toHaveURL(new RegExp(`${base}$`));
  await expect(fan.page.getByText("Sample Barn")).toHaveCount(0);
  await expect(fan.page.getByRole("link", { name: "Change history" })).toHaveCount(0);
  await fan.page.getByRole("button", { name: "Follow Sample Noble Grove" }).click();
  await expect(fan.page.getByRole("button", { name: "Following" })).toBeVisible();
  await fan.page.goto("/horses/following");
  await expect(fan.page.getByRole("link", { name: /Sample Noble Grove/ })).toBeVisible();
  await checkA11y(fan.page, "horses-following");
  await shot(fan.page, "horses-following");
  await fan.page.goto(`${base}/history`);
  await expect(fan.page.getByText("Only owners and editors see the history")).toBeVisible();
});

test("a horse's story: milestones, seasons, birthday, and retired or died", async ({ browser }) => {
  const { page, id: me } = await member(browser, "horsestory");
  const [h] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, barn_name, foal_year, foaled_on, audience) values ($1, 'Sample Willow Creek', 'Willow', extract(year from current_date)::int - 9, (current_date + 7 - interval '9 years')::date, 'public') returning id`, [me]);
  await sql(`insert into horsegpt.results (animal_id, horse_name, event_id, class_id, place, money_cents, time_text, recorded_by)
    select $1, 'Sample Willow Creek', c.event_id, c.id, 1, 25000, '15.234', $2 from horsegpt.classes c join horsegpt.events e on e.id = c.event_id where e.starts_on is not null limit 1`, [h.id, me]);
  await page.goto("/horses", { waitUntil: "networkidle" });
  await expect(page.getByTestId("birthdays")).toContainText("Willow");
  await expect(page.getByTestId("birthdays")).toContainText("turns 9");
  await shot(page, "horses-birthday");
  const story = `/horses/a-${h.id}?tab=story`;
  await page.goto(story, { waitUntil: "networkidle" });
  const adding = page.getByRole("group").filter({ has: page.getByRole("button", { name: "Add milestone" }) });
  await page.getByText("Add a milestone").click();
  await page.getByRole("button", { name: "Add milestone" }).click();
  await expect(pageAlert(page)).toContainText("Type what happened");
  await adding.getByLabel("What happened").fill("First time around the pattern");
  await adding.getByLabel("Day", { exact: true }).fill("2024-05-04");
  await adding.getByLabel("Kind", { exact: true }).selectOption("Training");
  await adding.getByLabel("Pin it to the top").check();
  await page.getByRole("button", { name: "Add milestone" }).click();
  await expect(page.getByTestId("milestones")).toContainText("First time around the pattern", { timeout: 15_000 });
  await expect(page.getByTestId("milestones")).toContainText("Pinned");
  await expect(page.getByTestId("horse-story")).toContainText("May 4, 2024");
  await expect(page.getByTestId("horse-story")).toContainText("Foaled");
  await page.getByLabel("Change First time around the pattern").click();
  await page.getByTestId("milestones").getByLabel("What happened").fill("First clean pattern");
  await page.getByRole("button", { name: "Save milestone" }).click();
  await expect(page.getByTestId("horse-story")).toContainText("First clean pattern", { timeout: 15_000 });
  await checkA11y(page, "horse-story");
  await shot(page, "horse-story");
  await page.getByRole("link", { name: "People", exact: true }).last().click();
  await expect(page.getByTestId("horse-story")).toHaveCount(0);

  // A title shows at the top of the page, and the owner sees what is still missing there.
  await sql(`insert into horsegpt.horse_milestones (animal_id, happened_on, kind, title, created_by) values ($1, '2024-06-01', 'Title or award', 'Sample Futurity Champion', $2)`, [h.id, me]);
  const [visit] = await sql<{ id: string }>(`insert into horsegpt.calendar_events (created_by, animal_id, area_code, title, starts_at) values ($2, $1, (select code from horsegpt.management_areas order by code limit 1), 'Sample farrier visit', now() + interval '3 days') returning id`, [h.id, me]);
  await page.goto(`/horses/a-${h.id}`, { waitUntil: "networkidle" });
  await expect(page.getByText("Sample Futurity Champion", { exact: true })).toBeVisible();
  await page.getByText("Finish this page", { exact: true }).click();
  await expect(page.getByTestId("page-guide").getByRole("link", { name: "Add a photo" })).toBeVisible();
  await expect(page.getByTestId("page-guide")).not.toContainText("foaling year");
  await shot(page, "horse-page-guide");

  await page.goto(story, { waitUntil: "networkidle" });
  await page.getByText("Edit about, or mark retired or died").click();
  await page.getByLabel("Willow is").selectOption("died");
  await page.getByRole("main").getByLabel("Date").fill("2025-02-01");
  await page.getByRole("textbox", { name: "About Willow" }).fill("Raised on the place and never took a wrong step.");
  await page.getByLabel("In memory").fill("Best horse we ever had.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByTestId("tribute")).toContainText("Best horse we ever had.", { timeout: 15_000 });
  expect((await sql<{ status: string }>(`select status from horsegpt.calendar_events where id = $1`, [visit.id]))[0].status, "its reminders stop").toBe("cancelled");
  await expect(page.getByText(/Remembered, \d{4} to 2025/)).toBeVisible();
  await checkA11y(page, "horse-remembered");
  await shot(page, "horse-remembered");
  await page.goto("/horses");
  await expect(page.getByTestId("birthdays")).toHaveCount(0);
  await page.getByText("Past horses (1)").click();
  await expect(page.getByRole("link", { name: /Willow/ })).toBeVisible();

  // Another member reads it and gets nothing to change.
  const other = await member(browser, "storyreader");
  await other.page.goto(story, { waitUntil: "networkidle" });
  await expect(other.page.getByTestId("milestones")).toContainText("First clean pattern");
  await expect(other.page.getByText("Add a milestone")).toHaveCount(0);
  await expect(other.page.getByText("Edit about")).toHaveCount(0);
});
