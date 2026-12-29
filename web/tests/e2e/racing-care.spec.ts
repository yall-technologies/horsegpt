import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { sql } from "./helpers";
import { another, good, signUp } from "./social-seed";

// Race picks when something is off: results a member asked not to see, a race in another time zone, and settings or picks that don't load.
// Everybody and everything here is made up. No money anywhere.

/** A picture of the whole screen for a person to look at. The page scrolls inside itself, so the window is made tall enough first. */
async function shot(page: Page, name: string) {
  const size = page.viewportSize()!;
  await page.setViewportSize({ ...size, height: 2600 });
  await page.screenshot({ path: `/tmp/race-care-${name}-${test.info().project.name}.png` });
  await page.setViewportSize(size);
}
const LA_DAY = (ahead: number) => new Date(Date.now() + ahead * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });

/** A typed race with two horses. `starts` is said the database's way. */
async function typed(owner: string, starts = "now() + interval '1 day'", tz = "America/Chicago"): Promise<{ id: string; horses: string[] }> {
  const [{ id }] = await sql<{ id: string }>(`insert into horsegpt.race_cards (track, race_date, race_no, surface, created_by, starts_at, tz)
    values ($1, ((${starts}) at time zone $3)::date, 4, 'dirt', $2, ${starts}, $3) returning id`, [`Sample Downs ${randomUUID().slice(0, 5)}`, owner, tz]);
  const e = await sql<{ id: string }>(`insert into horsegpt.race_entries (card_id, program_no, horse_name) values ($1, '1', 'Sample Dancer'), ($1, '2', 'Sample Comet') returning id`, [id]);
  return { id, horses: e.map((x) => x.id) };
}
/** While `during` runs, one member can't read one table, the way a slow or broken database would answer. Nobody else notices. */
async function unread(table: "race_players" | "race_picks", member: string, during: () => Promise<void>) {
  const name = `zz_down_${randomUUID().slice(0, 8)}`;
  await sql(`create function horsegpt.${name}() returns boolean language plpgsql stable as $f$ begin
      if auth.uid() = '${member}' then raise exception 'made-up database trouble'; end if; return true; end $f$;
    grant execute on function horsegpt.${name}() to authenticated;
    create policy ${name} on horsegpt.${table} as restrictive for select to authenticated using (horsegpt.${name}());`);
  try { await during(); } finally { await sql(`drop policy ${name} on horsegpt.${table}; drop function horsegpt.${name}();`); }
}
const finished = (page: Page) => page.getByText(/^Finished \d/);

test("hidden results stay hidden on a show's class before it is final, places and past results alike, until I tap", async ({ page }) => {
  const me = await signUp(page, "race-hide");
  const slug = `sample-${randomUUID().slice(0, 8)}`;
  await sql(`set session_replication_role = replica;
    insert into horsegpt.events (owner_id, name, slug, starts_on, status) values ('${me.id}', 'Sample Spring Classic', '${slug}', current_date + 2, 'published');
    set session_replication_role = origin;`);
  const [ev] = await sql<{ id: string }>(`select id from horsegpt.events where slug = $1`, [slug]);
  const [cls] = await sql<{ id: string }>(`insert into horsegpt.classes (event_id, name, discipline, show_on_horsegpt) values ($1, 'Open Reining', 'reining', true) returning id`, [ev.id]);
  await sql(`insert into horsegpt.entries (event_id, class_id, entrant_id, horse_name, rider_name, status) values
    ($1, $2, $3, 'Sample Spin Doctor', 'Sample Rider A', 'entered'), ($1, $2, $3, 'Sample Slide Away', 'Sample Rider B', 'entered')`, [ev.id, cls.id, me.id]);
  await page.goto(`/race-picks/shows?event=${ev.id}`);
  await page.getByRole("button", { name: "Open picks" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Open Reining/ })).toBeVisible();
  const address = new URL(page.url()).pathname;
  await sql(`insert into horsegpt.race_players (user_id, hide_results) values ($1, true)`, [me.id]);
  await sql(`insert into horsegpt.results (event_id, class_id, horse_name, rider_name, place, score, status) values
    ($1, $2, 'Sample Spin Doctor', 'Sample Rider A', 1, 74.5, 'official'), ($1, $2, 'Sample Slide Away', 'Sample Rider B', 2, 72, 'official')`, [ev.id, cls.id]);
  expect((await sql<{ status: string }>(`select status from horsegpt.race_cards where class_id = $1`, [cls.id]))[0].status, "places are in, the class isn't final").toBe("closed");

  await page.goto(address);
  await expect(page.getByText("Results stay hidden until you tap.")).toBeVisible();
  await expect(finished(page)).toHaveCount(0);
  await expect(page.getByText(/Past results on HorseGPT/)).toHaveCount(0);
  await good(page, "race-hidden");
  await shot(page, "hidden");
  await page.getByRole("link", { name: "Show results" }).click();
  await expect(page.getByText("Finished 1st")).toBeVisible();
  await expect(page.getByText(/Past results on HorseGPT/).first()).toBeVisible();
});

test.describe("from another time zone", () => {
  test.use({ timezoneId: "America/New_York" });
  test("saving a video link never moves a race, and the post time is the race's own", async ({ page }) => {
    const me = await signUp(page, "race-tz");
    const night = `('${LA_DAY(3)} 22:00'::timestamp at time zone 'America/Los_Angeles')`;
    const { id } = await typed(me.id, night, "America/Los_Angeles");
    const when = async () => (await sql<{ t: string }>(`select to_char(starts_at at time zone 'America/Los_Angeles', 'YYYY-MM-DD HH24:MI') t from horsegpt.race_cards where id = $1`, [id]))[0].t;
    await page.goto(`/race-picks/${id}`);
    const time = page.getByLabel("Post time (optional)");
    await expect(time).toHaveValue("22:00");
    await expect(page.getByText("This is the time where the race is:")).toBeVisible();
    await expect(page.getByText("Los Angeles", { exact: true })).toBeVisible();
    await good(page, "race-away");
    await shot(page, "away");
    await page.getByLabel(/Live video/).fill("https://example.com/live");
    await page.getByRole("button", { name: "Save post time and links" }).click();
    await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
    expect(await when()).toBe(`${LA_DAY(3)} 22:00`);
    await page.reload();
    await time.fill("21:30");
    await page.getByRole("button", { name: "Save post time and links" }).click();
    await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
    expect(await when()).toBe(`${LA_DAY(3)} 21:30`);
  });
});

test("settings that don't load: the page says so, offers no form to save over them, and keeps results covered", async ({ page }) => {
  const me = await signUp(page, "race-set"), { id, horses } = await typed(me.id);
  await sql(`insert into horsegpt.race_players (user_id, shows) values ($1, 'only_me')`, [me.id]);
  await sql(`insert into horsegpt.race_picks (card_id, user_id, win_entry) values ($1, $2, $3)`, [id, me.id, horses[0]]);
  await page.goto("/race-picks/me");
  await expect(page.getByLabel("Who sees how you play")).toHaveValue("only_me");
  await unread("race_players", me.id, async () => {
    await page.goto("/race-picks/me");
    await expect(page.getByText("Your settings didn't load")).toBeVisible();
    await expect(page.getByRole("button", { name: "Save settings" })).toHaveCount(0);
    await good(page, "settings-down");
    await shot(page, "settings-down");
    await page.goto("/race-picks/leaders");
    await expect(page.getByText("Results stay hidden until you tap.")).toBeVisible();
  });
  await page.goto("/race-picks/me");
  await expect(page.getByLabel("Who sees how you play")).toHaveValue("only_me");
});

test("picks that don't load: open or closed, the page says so and nothing can be saved over the pick", async ({ page }) => {
  const me = await signUp(page, "race-pick"), { id, horses } = await typed(me.id);
  await sql(`insert into horsegpt.race_picks (card_id, user_id, win_entry, best, best_day) select $1, $2, $3, true, race_date from horsegpt.race_cards where id = $1`, [id, me.id, horses[0]]);
  await unread("race_picks", me.id, async () => {
    await page.goto(`/race-picks/${id}`);
    await expect(page.getByText("Your pick didn't load.")).toBeVisible();
    await expect(page.getByRole("button", { name: /my pick/ })).toHaveCount(0);
    await good(page, "pick-down");
    await shot(page, "pick-down");
    await page.goto("/race-picks/me");
    await expect(page.getByText("Your picks didn't load")).toBeVisible();
    await expect(page.getByText("No picks yet")).toHaveCount(0);
  });
  await page.goto(`/race-picks/${id}`);
  await expect(page.getByLabel("Win", { exact: true })).toHaveValue(horses[0]);
  await expect(page.getByLabel("Best pick of the day")).toBeChecked();
  await sql(`update horsegpt.race_cards set starts_at = now() - interval '1 hour' where id = $1`, [id]);
  await unread("race_picks", me.id, async () => {
    await page.goto(`/race-picks/${id}`);
    await expect(page.getByText("Your pick didn't load.")).toBeVisible();
    await expect(page.getByText("Picks are closed for this race.")).toHaveCount(0);
  });
});

test("a tap that comes too late never says a pick was taken back or a horse was taken out", async ({ page, browser }) => {
  const me = await signUp(page, "race-late"), pal = await another(browser, "race-pal"), { id, horses } = await typed(me.id);
  await sql(`insert into horsegpt.race_picks (card_id, user_id, win_entry) values ($1, $2, $3)`, [id, pal.id, horses[0]]);
  await Promise.all([page.goto(`/race-picks/${id}`), pal.page.goto(`/race-picks/${id}`)]);
  await expect(pal.page.getByRole("button", { name: "Take back my pick" })).toBeVisible();
  await sql(`update horsegpt.race_entries set finish_pos = 1 where id = $1`, [horses[0]]);
  await sql(`update horsegpt.race_cards set starts_at = now() - interval '1 hour', status = 'official', results_at = now() where id = $1`, [id]);
  await pal.page.getByRole("button", { name: "Take back my pick" }).click();
  await expect(pal.page.getByText(/^Nothing was taken back\./)).toBeVisible();
  await good(pal.page, "late-tap");
  await shot(pal.page, "late");
  await page.getByRole("button", { name: "Remove Sample Comet" }).click();
  await expect(page.getByText(/^Nothing was taken out\./)).toBeVisible();
  await pal.page.reload();
  await expect(pal.page.getByText("Results in").first()).toBeVisible();
  await expect(pal.page.getByText("Sample Dancer").first()).toBeVisible();
  expect((await sql(`select 1 from horsegpt.race_picks where card_id = $1`, [id])).length).toBe(1);
  expect((await sql(`select 1 from horsegpt.race_entries where card_id = $1`, [id])).length).toBe(2);
  await pal.close();
});

test("an invited member gets a way in; only who runs a league is offered to invite", async ({ page, browser }) => {
  const me = await signUp(page, "race-own"), pal = await another(browser, "race-inv"), name = `Sample League ${randomUUID().slice(0, 5)}`;
  const [g] = await sql<{ id: string }>(`insert into horsegpt.groups (owner_id, name, slug, visibility, join_rule) values ($1, $2, $3, 'members', 'invite') returning id`, [me.id, name, `sample-${randomUUID().slice(0, 8)}`]);
  const [l] = await sql<{ id: string }>(`insert into horsegpt.race_leagues (group_id, created_by, kind, game, starts_on, ends_on) values ($1, $2, 'league', 'points', current_date, current_date + 27) returning id`, [g.id, me.id]);
  await sql(`insert into horsegpt.group_members (group_id, user_id, role, status) values ($1, $2, 'member', 'invited'), ($1, $3, 'owner', 'active')`, [g.id, pal.id, me.id]);
  await pal.page.goto(`/race-picks/leagues/${l.id}`);
  await good(pal.page, "league-invited");
  await shot(pal.page, "invited");
  await pal.page.getByRole("button", { name: "Accept the invite" }).click();
  await expect(pal.page.getByRole("button", { name: "Accept the invite" })).toHaveCount(0);
  await pal.page.goto(`/race-picks/leagues/${l.id}`);
  await expect(pal.page.getByRole("link", { name: "Open the group" })).toBeVisible();
  await expect(pal.page.getByRole("link", { name: "Invite people" })).toHaveCount(0);
  await page.goto(`/race-picks/leagues/${l.id}`);
  await expect(page.getByRole("link", { name: "Invite people" })).toBeVisible();
  await pal.close();
});

test("racing words explains the pick form, and a race shared to the feed is a link that opens it", async ({ page }) => {
  const me = await signUp(page, "race-words"), { id } = await typed(me.id);
  await page.goto("/race-picks/words");
  await expect(page.getByRole("heading", { name: "Words on the pick form" })).toBeVisible();
  for (const w of ["Win", "Place", "Show", "Exacta", "Scratch"]) await expect(page.getByRole("term").filter({ hasText: new RegExp(`^${w}$`) }).first()).toBeVisible();
  await good(page, "words");
  await shot(page, "words");
  await page.goto(`/race-picks/${id}`);
  await page.getByRole("link", { name: /Share/ }).first().click();
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page).toHaveURL(/\/feed\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("link", { name: new RegExp(`race-picks/${id}`) })).toBeVisible();
});

test("the new sentences read in Spanish too", async ({ page, context, baseURL }) => {
  const me = await signUp(page, "race-es2"), { id, horses } = await typed(me.id, "now() + interval '1 day'", "America/Los_Angeles");
  await sql(`insert into horsegpt.race_picks (card_id, user_id, win_entry) values ($1, $2, $3)`, [id, me.id, horses[0]]);
  await sql(`insert into horsegpt.race_players (user_id, shows) values ($1, 'only_me')`, [me.id]);
  await context.addCookies([{ name: "hg_lang", value: "es", url: baseURL! }]);
  await page.goto(`/race-picks/${id}`);
  await expect(page.getByText("Esta es la hora del lugar de la carrera:")).toBeVisible();
  await shot(page, "es-race");
  await page.goto("/race-picks/words");
  for (const w of ["Ganador", "Primero o segundo", "Entre los tres", "Orden exacto", "Retirado"]) await expect(page.getByRole("term").filter({ hasText: new RegExp(`^${w}$`) }).first()).toBeVisible();
  await expect(page.getByText("El caballo llega primero.", { exact: true })).toBeVisible();
  await shot(page, "es-words");
  await page.goto("/race-picks");
  await page.getByText("Cómo funcionan los puntos").click();
  await expect(page.getByText("Ganador: 5 puntos cuando tu caballo llega primero.")).toBeVisible();
  await shot(page, "es-home");
  await unread("race_players", me.id, async () => {
    await page.goto("/race-picks/me");
    await expect(page.getByText("Tus ajustes no cargaron")).toBeVisible();
    await shot(page, "es-settings-down");
  });
  await unread("race_picks", me.id, async () => {
    await page.goto(`/race-picks/${id}`);
    await expect(page.getByText("Tu pronóstico no cargó.")).toBeVisible();
    await shot(page, "es-pick-down");
  });
});
