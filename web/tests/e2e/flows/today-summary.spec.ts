import pg from "pg";
import { test, expect, SEED_MEMBER, checkA11y } from "./member";
import { sql, uniqueEmail } from "../helpers";

// Flow: the AI's summary on Today, answered by the stand-in AI. And a reminder for a kind and a group of horses, by tap and by sentence,
// with a mare's result saved from the date's own page.
const name = (what: string) => `${what} ${uniqueEmail("x").slice(2, 10)}`;
const me = async () => (await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [SEED_MEMBER.email]))[0]!.id;
const add = async (title: string, daysAgo: number) => sql(`insert into horsegpt.calendar_events (created_by, area_code, kind, title, starts_at, all_day, tz)
  values ($1, 'barn', 'event', $2, ((now() at time zone 'America/Chicago')::date - $3::int + time '12:00') at time zone 'America/Chicago', true, 'America/Chicago')`, [await me(), title, daysAgo]);
const SETTING_CACHE_MS = 40_000;

test("the summary: written from my dates, the made-up line dropped, saved, and gone when Admin turns it off", async ({ page }) => {
  test.setTimeout(SETTING_CACHE_MS * 5);
  // The switch is one for the whole site, so phone and laptop take turns.
  const turn = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres" });
  await turn.connect();
  await turn.query("select pg_advisory_lock(hashtext('today-summary-switch'))");
  const flip = (v: string) => sql("update horsegpt.system_settings set value = to_jsonb($1::text) where key = 'daysheet_ai_summary_on'", [v]);
  for (const t of ["Order hay", "Check the fence", "Wash blankets"]) await add(name(t), 0);
  await sql("delete from horsegpt.day_summaries where user_id = $1", [await me()]);
  await page.goto("/today");
  await expect(page.getByRole("heading", { name: "Due today" })).toBeVisible();
  const card = page.getByRole("region", { name: "Your day in short" });
  try {
    await flip("on");
    await expect(async () => { await page.goto("/today"); await expect(card).toBeVisible({ timeout: 5000 }); }).toPass({ timeout: SETTING_CACHE_MS });
    await expect(card).toContainText("comes first.");
    await expect(card).not.toContainText("99");
    await checkA11y(page, "today-summary");
    const said = await card.getByRole("listitem").first().innerText();
    await page.reload();
    await expect(card).toContainText(said.split("\n")[0]!);
    const [row] = await sql<{ tries: number }>("select tries from horsegpt.day_summaries where user_id = $1", [await me()]);
    expect(row!.tries).toBe(1);
    await card.getByRole("link").first().click();
    await expect(page).toHaveURL(/\/calendar\/[0-9a-f-]{36}/);
  } finally { await flip("off"); }
  await expect(async () => { await page.goto("/today"); await expect(page.getByRole("heading", { name: "Due today" })).toBeVisible(); await expect(card).toHaveCount(0, { timeout: 1000 }); }).toPass({ timeout: SETTING_CACHE_MS });
  await turn.end();
});

test("pick a kind from the list and the form fills the rest", async ({ page }) => {
  await page.goto("/reminders");
  const form = page.getByRole("dialog");
  await expect(async () => { await page.getByRole("button", { name: "Fill it in yourself" }).click(); await expect(form).toBeVisible({ timeout: 1000 }); }).toPass();
  await form.getByLabel("What kind").selectOption("Coggins test");
  await expect(form.getByLabel("What is it")).toHaveValue("Coggins test");
  await expect(form.getByLabel("Area")).toHaveValue("travel");
  const title = name("Coggins");
  await form.getByLabel("What is it").fill(title);
  await form.getByRole("checkbox", { name: new RegExp(`^${SEED_MEMBER.barnName}\\b`) }).first().check();
  await checkA11y(page, "reminder-kind");
  await form.getByRole("button", { name: "Save date" }).click();
  await expect(page.getByRole("status").filter({ hasText: `Saved: ${title}` })).toBeVisible();
  const [e] = await sql<{ kind: string; area_code: string; visibility: string }>("select kind, area_code, visibility from horsegpt.calendar_events where title = $1", [title]);
  expect(e).toEqual({ kind: "coggins", area_code: "travel", visibility: "private" });
});

test("remind me to check the broodmares: every mare is on it, and her result is saved from there", async ({ page }) => {
  const mare = name("Sample Mare"), id = await me();
  const [h] = await sql<{ id: string }>("insert into horsegpt.animals (owner_id, name, sex, visibility) values ($1, $2, 'mare', 'private') returning id", [id, mare]);
  const [b] = await sql<{ id: string }>(`insert into horsegpt.breedings (created_by, season_year, mare_animal_id, mare_name, stallion_name, status, bred_dates)
    values ($1, extract(year from now())::int, $2, $3, 'SAMPLE STUD', 'bred', array[(now() - interval '16 days')::date]) returning id`, [id, h!.id, mare]);
  const tag = name("barn").split(" ")[1]!;
  await page.goto("/reminders");
  await page.getByLabel("Quick log").last().fill(`remind me to check the broodmares ${tag} today`);
  await page.getByRole("button", { name: "Go" }).click();
  const card = page.getByRole("region", { name: "Confirm" });
  await expect(card).toContainText(mare);
  await card.getByRole("button", { name: "Save reminder" }).click();
  await expect(card).toContainText("Saved");
  const [e] = await sql<{ id: string }>("select id from horsegpt.calendar_events where created_by = $1 and title ilike $2", [id, `%${tag}%`]);
  await page.goto(`/calendar/${e!.id}`);
  const row = page.getByRole("region", { name: "How did each mare check?" }).getByRole("listitem").filter({ hasText: mare });
  await checkA11y(page, "mare-checks");
  await row.getByRole("button", { name: "In foal", exact: true }).click();
  await expect(row).toContainText("In foal, today");
  const [after] = await sql<{ status: string }>("select status from horsegpt.breedings where id = $1", [b!.id]);
  expect(after!.status).toBe("in_foal");
  await sql("delete from horsegpt.breedings where id = $1", [b!.id]);
  await sql("delete from horsegpt.animals where id = $1", [h!.id]);
});
