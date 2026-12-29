import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { sql } from "./helpers";
import { another, good, signUp } from "./social-seed";

// The smaller links of Race picks and Fan games, each really pressed, and Fan games inside a phone's width. Everybody and everything here is made up.

const DAY = (ahead: number) => new Date(Date.now() + ahead * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
const TAG = randomUUID().slice(0, 5);
const main = (page: Page) => page.getByRole("main");

async function typed(owner: string, track: string, starts: string, horse = "Sample Dancer"): Promise<{ id: string; horses: string[] }> {
  const [{ id }] = await sql<{ id: string }>(`insert into horsegpt.race_cards (track, race_date, race_no, surface, created_by, starts_at, tz)
    values ($1, ((${starts}) at time zone 'America/Chicago')::date, 4, 'dirt', $2, ${starts}, 'America/Chicago') returning id`, [track, owner]);
  const e = await sql<{ id: string }>(`insert into horsegpt.race_entries (card_id, program_no, horse_name) values ($1, '1', $2), ($1, '2', 'Sample Comet') returning id`, [id, horse]);
  return { id, horses: e.map((x) => x.id) };
}
async function show(owner: string): Promise<{ ev: string; cls: string }> {
  const slug = `sample-${randomUUID().slice(0, 8)}`;
  await sql(`set session_replication_role = replica;
    insert into horsegpt.events (owner_id, name, slug, starts_on, status) values ('${owner}', 'Sample Spring Classic', '${slug}', current_date + 2, 'published');
    set session_replication_role = origin;`);
  const [ev] = await sql<{ id: string }>(`select id from horsegpt.events where slug = $1`, [slug]);
  const [cls] = await sql<{ id: string }>(`insert into horsegpt.classes (event_id, name, discipline, show_on_horsegpt) values ($1, 'Open Reining With A Long Class Name', 'reining', true) returning id`, [ev.id]);
  await sql(`insert into horsegpt.entries (event_id, class_id, entrant_id, horse_name, rider_name, status) values
    ($1, $2, $3, 'Sample Spin Doctor ${TAG}', 'Sample Rider A', 'entered'), ($1, $2, $3, 'Sample Slide Away ${TAG}', 'Sample Rider B', 'entered')`, [ev.id, cls.id, owner]);
  return { ev: ev.id, cls: cls.id };
}
/** While `during` runs, one member finds nothing in one table. Nobody else notices. */
async function nothingIn(table: string, member: string, during: () => Promise<void>) {
  const name = `zz_none_${randomUUID().slice(0, 8)}`;
  await sql(`create policy ${name} on horsegpt.${table} as restrictive for select to authenticated using (auth.uid() <> '${member}');`);
  try { await during(); } finally { await sql(`drop policy ${name} on horsegpt.${table};`); }
}
/** What sticks out past the right edge of the screen, leaving out rows made to scroll sideways. */
const cutOff = (page: Page) => page.evaluate(() => [...(document.querySelector("main") ?? document.body).querySelectorAll("*")].filter((e) => {
  const r = e.getBoundingClientRect();
  if (!r.width || r.right <= document.documentElement.clientWidth + 1) return false;
  for (let a = e.parentElement; a && a.tagName !== "MAIN"; a = a.parentElement) if (/auto|scroll/.test(getComputedStyle(a).overflowX)) return false;
  return true;
}).map((e) => `${e.tagName} ${(e.textContent ?? "").slice(0, 50)}`));

test("Fan games stay inside the screen, in English and in Spanish", async ({ page, context, baseURL }) => {
  const me = await signUp(page, "fan-fit"), { ev, cls } = await show(me.id);
  await page.goto(`/fan?event=${ev}`);
  await expect(main(page).getByText(`Sample Spin Doctor ${TAG}`).first()).toBeVisible();
  for (const lang of ["en", "es"]) {
    await context.addCookies([{ name: "hg_lang", value: lang, url: baseURL! }]);
    for (const path of ["/fan", `/fan?event=${ev}`, `/fan?event=${ev}&tab=board`, `/fan?event=${ev}&tab=judge&class=${cls}`]) {
      await page.goto(path);
      await expect(page.getByText(lang === "es" ? "HorseGPT no acepta apuestas." : "HorseGPT doesn’t take bets.")).toBeVisible();
      expect(await cutOff(page), `${lang} ${path.replace(ev, "[id]")}`).toEqual([]);
    }
    await page.goto(`/fan?event=${ev}`);
    await expect(page.getByText(lang === "es" ? "HorseGPT no acepta apuestas." : "HorseGPT doesn’t take bets.")).toBeVisible();
    await page.screenshot({ path: `/tmp/race-rest-fan-${lang}-${test.info().project.name}.png`, fullPage: true });
  }
});

test("race tiles open their race from the day, my game and a fan club", async ({ page }) => {
  const me = await signUp(page, "race-tile"), track = `Sample Downs ${randomUUID().slice(0, 5)}`, horse = `Sample Star ${randomUUID().slice(0, 5)}`;
  const { id, horses } = await typed(me.id, track, "now() + interval '1 day'", horse);
  await sql(`insert into horsegpt.race_picks (card_id, user_id, win_entry) values ($1, $2, $3)`, [id, me.id, horses[0]]);
  const opens = async () => { await main(page).getByRole("link", { name: new RegExp(`${track}, race 4`) }).first().click(); await expect(page).toHaveURL(new RegExp(`/race-picks/${id}$`)); };
  await page.goto(`/race-picks/day?${new URLSearchParams({ track, date: DAY(1) })}`);
  await opens();
  await page.goto("/race-picks/me");
  await expect(page.getByRole("region", { name: "Waiting for results" })).toBeVisible();
  await opens();
  await page.goto("/race-picks/leagues/new?kind=club");
  await page.getByLabel("Name", { exact: true }).fill(`${horse} fans`);
  await page.getByLabel("Name of the horse or rider").fill(horse);
  await page.getByRole("button", { name: "Start the fan club" }).click();
  await expect(page.getByRole("heading", { name: `Races ahead with ${horse}` })).toBeVisible();
  await opens();
});

test("a hidden week's top shows when I ask, and a picker's name opens their page", async ({ page, browser }) => {
  const me = await signUp(page, "race-week"), pal = await another(browser, "race-pal"), track = `Sample Downs ${randomUUID().slice(0, 5)}`;
  const { id, horses } = await typed(me.id, track, "now() - interval '1 hour'");
  for (const who of [me.id, pal.id]) await sql(`insert into horsegpt.race_picks (card_id, user_id, win_entry) values ($1, $2, $3)`, [id, who, horses[0]]);
  await sql(`update horsegpt.race_entries set finish_pos = 1 where id = $1`, [horses[0]]);
  await sql(`update horsegpt.race_cards set status = 'official', results_at = now() where id = $1`, [id]);
  await sql(`select horsegpt.race_score_card($1, false)`, [id]);
  await page.goto(`/race-picks/${id}`);
  await page.getByRole("region", { name: /^Members/ }).locator(`a[href="/members/${pal.handle}"]`).click();
  await expect(page).toHaveURL(new RegExp(`/members/${pal.handle}$`));
  await sql(`insert into horsegpt.race_players (user_id, hide_results) values ($1, true)`, [me.id]);
  await page.goto("/race-picks");
  const week = page.getByRole("region", { name: "Top this week" });
  await expect(week.getByTestId("race-board")).toHaveCount(0);
  await week.getByRole("link", { name: "Show results" }).click();
  await expect(week.getByTestId("race-board")).toBeVisible();
  await good(page, "week-top");
  await pal.close();
});

test("a show's own video links and a horse's past results open", async ({ page }) => {
  const me = await signUp(page, "race-video"), { ev, cls } = await show(me.id);
  await page.goto(`/race-picks/shows?event=${ev}`);
  await page.getByRole("button", { name: "Open picks" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Open Reining/ })).toBeVisible();
  const address = new URL(page.url()).pathname;
  await sql(`insert into horsegpt.event_streams (event_id, class_id, title, url, kind) values ($1, $2, 'Sample main ring', 'https://example.com/ring', 'live')`, [ev, cls]);
  await sql(`insert into horsegpt.results (event_id, class_id, horse_name, rider_name, place, score, status) values ($1, $2, 'Sample Spin Doctor ${TAG}', 'Sample Rider A', 1, 74.5, 'official')`, [ev, cls]);
  await page.goto(address);
  const video = page.getByRole("list", { name: "Video" }).getByRole("link", { name: "Watch live: Sample main ring" });
  await expect(video).toHaveAttribute("href", "https://example.com/ring");
  await expect(video).toHaveAttribute("target", "_blank");
  await page.getByText(/^Past results on HorseGPT \(\d+\)$/).first().click();
  await expect(main(page).getByText(/^1st · Sample Spring Classic, Open Reining/)).toBeVisible();
});

test("with nothing there yet, each page offers the next step and it works", async ({ page }) => {
  const me = await signUp(page, "race-none");
  await page.goto(`/race-picks/day?${new URLSearchParams({ track: `Sample Nowhere ${randomUUID().slice(0, 5)}`, date: DAY(3) })}`);
  await expect(page.getByText("No races this day")).toBeVisible();
  await main(page).getByRole("link", { name: "Add a race" }).click();
  await expect(page).toHaveURL(/\/race-picks\/new$/);
  await nothingIn("race_cards", me.id, async () => {
    await page.goto("/race-picks");
    await expect(page.getByText("No races yet")).toBeVisible();
    await main(page).getByRole("link", { name: "Add a race" }).last().click();
    await expect(page).toHaveURL(/\/race-picks\/new$/);
  });
  await nothingIn("glossary_terms", me.id, async () => {
    await page.goto("/race-picks/words");
    await expect(page.getByText("No racing words yet")).toBeVisible();
    await main(page).getByRole("link", { name: "See all horse words" }).click();
    await expect(page).toHaveURL(/\/learn\/glossary$/);
  });
});
