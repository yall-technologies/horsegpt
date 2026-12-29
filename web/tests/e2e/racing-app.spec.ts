import { test, expect, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { sql } from "./helpers";
import { another, befriend, good, signUp, type Someone } from "./social-seed";

// The Racing app from start to finish, on phone and laptop size: post times, hidden picks, results two members agree on, picks at a real show,
// my game, leagues, fan clubs, watch parties, and results that stay hidden until asked for. Every name is made up. No money anywhere.

const CHICAGO = (ahead: number) => new Date(Date.now() + ahead * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
const HORSES = "1, Sample Dancer, Sample Jockey, Sample Trainer\n2, Sample Comet\n3, Sample Dust\n4, Sample Moon";

async function addRace(page: Page, track: string): Promise<string> {
  await page.goto("/race-picks/new");
  await page.getByLabel("Track").fill(track);
  await page.getByLabel("Race number").fill("4");
  await page.getByLabel("Date", { exact: true }).fill(CHICAGO(1));
  await page.getByLabel("Post time (optional)").fill("13:30");
  await page.getByLabel("Horses in the race").fill(HORSES);
  await page.getByRole("button", { name: "Save race" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `${track}, race 4` })).toBeVisible();
  return new URL(page.url()).pathname.split("/").pop() ?? "";
}
async function pickWinner(page: Page, id: string, horse: string, best = false) {
  await page.goto(`/race-picks/${id}`);
  await page.getByLabel("Win", { exact: true }).selectOption({ label: horse });
  if (best) await page.getByLabel("Best pick of the day").check();
  await page.getByRole("button", { name: "Save my pick" }).click();
  await expect(page.getByText("Your pick is saved.")).toBeVisible();
}
/** Post time goes by: the race is now today, an hour ago. */
const run = (id: string) => sql(`update horsegpt.race_cards set starts_at = now() - interval '1 hour', race_date = (now() at time zone 'America/Chicago')::date where id = $1`, [id]);
async function typeResults(page: Page, id: string, order: string[]) {
  await page.goto(`/race-picks/${id}`);
  for (const [i, horse] of order.entries()) await page.getByLabel(`Finish for ${horse}`).fill(String(i + 1));
  await page.getByRole("button", { name: "Save results" }).click();
  await expect(page.getByText("Results saved.")).toBeVisible();
}
/** A race that ran: both picked, the owner typed the results and the other member agreed. */
async function finished(page: Page, browser: Browser, track: string): Promise<{ me: Someone; pal: Someone; id: string }> {
  const me = await signUp(page, "race-a"), pal = await another(browser, "race-b");
  const id = await addRace(page, track);
  await pickWinner(page, id, "1 Sample Dancer", true);
  await pickWinner(pal.page, id, "2 Sample Comet");
  await run(id);
  await typeResults(page, id, ["1 Sample Dancer", "2 Sample Comet"]);
  await pal.page.goto(`/race-picks/${id}`);
  await pal.page.getByRole("button", { name: "They’re right" }).click();
  await expect(pal.page.getByText("You said these results are right.")).toBeVisible();
  return { me, pal, id };
}
const newTrack = () => `Sample Downs ${randomUUID().slice(0, 5)}`;

test("one race: picks stay hidden until post time, then results two members agree on give points", async ({ page, browser }) => {
  const track = newTrack();
  await signUp(page, "race-a");
  const pal = await another(browser, "race-b");
  const id = await addRace(page, track);
  await expect(page.getByText(/Picks close in/)).toBeVisible();
  await expect(page.getByText(/bet on|odds|wager/i)).toHaveCount(0);
  await pickWinner(page, id, "1 Sample Dancer", true);
  await page.reload();
  await expect(page.getByLabel("Best pick of the day")).toBeChecked();
  await good(page, "race-open");

  await pal.page.goto(`/race-picks/${id}`);
  await expect(pal.page.getByText("1 member picked so far")).toBeVisible();
  await expect(pal.page.getByText("Other members’ picks show once this race closes.")).toBeVisible();
  await expect(pal.page.getByRole("heading", { name: "Run this race" })).toHaveCount(0);
  await pickWinner(pal.page, id, "2 Sample Comet");
  const ics = await pal.page.request.get(`/race-picks/${id}/ics`);
  expect(await ics.text()).toContain(`SUMMARY:${track}\\, race 4`);
  await pal.page.getByRole("button", { name: "Take back my pick" }).click();
  await expect(pal.page.getByRole("button", { name: "Save my pick" })).toBeVisible();
  await pickWinner(pal.page, id, "2 Sample Comet");

  await run(id);
  await pal.page.goto(`/race-picks/${id}`);
  await expect(pal.page.getByText("Picks are closed", { exact: true })).toBeVisible();
  await expect(pal.page.getByRole("button", { name: /my pick/ })).toHaveCount(0);
  await expect(pal.page.getByText("Members’ picks (2)")).toBeVisible();
  await expect(pal.page.getByText("Casey R.")).toHaveCount(3); // one name a member everywhere: my pick, and both in the list
  await expect(pal.page.getByText("50% picked it to win")).toHaveCount(2);
  await good(pal.page, "race-closed");

  await typeResults(page, id, ["1 Sample Dancer", "2 Sample Comet"]);
  await expect(page.getByText("10 points").first()).toBeVisible(); // a winner is 5, and the best pick of the day counts twice
  await expect(page.getByText("Your own points count once another member confirms these results.")).toBeVisible();
  await pal.page.reload();
  await pal.page.getByRole("button", { name: "They’re right" }).click();
  await expect(pal.page.getByText("1 of 1 members confirmed")).toBeVisible();
  await pal.page.getByRole("button", { name: "Vote race of the day" }).click();
  await expect(pal.page.getByRole("list", { name: "Points on this race" }).getByRole("listitem").first()).toContainText("10");
  await good(pal.page, "race-results");

  await pal.page.getByRole("link", { name: "All races this day" }).click();
  await expect(pal.page.getByText(/Race of the day:.*1 vote/)).toBeVisible();
  await good(pal.page, "race-day");
  await page.goto(`/race-picks/leaders?${new URLSearchParams({ track })}`);
  await expect(page.getByText(/Local legend at .*1 winner in 90 days/)).toBeVisible();
  await expect(page.getByRole("list", { name: "Leaders" }).getByRole("listitem").first()).toContainText("You");
  await good(page, "leaders");
  await page.getByRole("link", { name: "Winners", exact: true }).click();
  await expect(page).toHaveURL(/view=winners.*track=|track=.*view=winners/);
  await pal.close();
});

test("a class at a real show: open picks, the show's own results score them", async ({ page }) => {
  const me = await signUp(page, "race-show");
  const slug = `sample-${randomUUID().slice(0, 8)}`, name = `Sample Fall Classic ${slug.slice(-4)}`;
  await sql(`set session_replication_role = replica;
    insert into horsegpt.events (owner_id, name, slug, starts_on, status) values ('${me.id}', '${name}', '${slug}', current_date + 2, 'published');
    set session_replication_role = origin;`);
  const [ev] = await sql<{ id: string }>(`select id from horsegpt.events where slug = $1`, [slug]);
  const [cls] = await sql<{ id: string }>(`insert into horsegpt.classes (event_id, name, discipline, show_on_horsegpt) values ($1, 'Open Reining', 'reining', true) returning id`, [ev.id]);
  await sql(`insert into horsegpt.entries (event_id, class_id, entrant_id, horse_name, rider_name, status) values
    ($1, $2, $3, 'Sample Spin Doctor', 'Sample Rider A', 'entered'), ($1, $2, $3, 'Sample Slide Away', 'Sample Rider B', 'entered')`, [ev.id, cls.id, me.id]);

  await page.goto(`/race-picks/shows?event=${ev.id}`);
  await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
  await expect(page.getByText(/2 entered/)).toBeVisible();
  await good(page, "shows");
  await page.getByRole("button", { name: "Open picks" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Open Reining, ${name}` })).toBeVisible();
  const id = new URL(page.url()).pathname.split("/").pop() ?? "";
  await expect(page.getByRole("heading", { name: "Run this race" })).toHaveCount(0);
  await pickWinner(page, id, "Sample Spin Doctor, Sample Rider A");

  await sql(`insert into horsegpt.results (event_id, class_id, horse_name, rider_name, place, score, status) values
    ($1, $2, 'Sample Spin Doctor', 'Sample Rider A', 1, 74.5, 'official'), ($1, $2, 'Sample Slide Away', 'Sample Rider B', 2, 72, 'official')`, [ev.id, cls.id]);
  await sql(`update horsegpt.classes set status = 'final' where id = $1`, [cls.id]);
  await page.goto(`/race-picks/${id}`);
  await expect(page.getByText("Official results from the show.")).toBeVisible();
  await expect(page.getByText("5 points").first()).toBeVisible();
  await good(page, "show-race");
  await page.goto("/notifications");
  await expect(page.getByText(/Open Reining/).first()).toBeVisible();
});

test("my game: points, level, streaks, badges, a file to keep, and results that stay hidden until I tap", async ({ page, browser }) => {
  const track = newTrack(), { pal, id } = await finished(page, browser, track);
  await page.goto("/race-picks/me");
  await expect(page.getByText("1 (100%)")).toBeVisible();
  await expect(page.getByText("1 winner in a row")).toBeVisible();
  await expect(page.getByText("1 day in a row")).toBeVisible();
  await expect(page.getByRole("heading", { name: "My badges" })).toBeVisible();
  await expect(page.getByText("Came in")).toBeVisible();
  const past = page.getByRole("region", { name: "Past picks" });
  await expect(past.getByText("Sample Dancer")).toBeVisible();
  await expect(past.getByText("Sample Comet"), "the other member's pick never shows as mine").toHaveCount(0);
  await good(page, "my-game");
  const csv = await (await page.request.get("/race-picks/me/csv")).text();
  expect(csv).toContain("Sample Dancer");
  expect(csv).toMatch(/,10\r?\n/);

  await page.getByLabel("Hide results until I tap").check();
  await page.getByLabel("Who sees how you play").selectOption("only_me");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
  await page.goto("/race-picks/me");
  await expect(page.getByRole("link", { name: "Show my results" })).toBeVisible();
  await expect(page.getByText("1 winner in a row")).toHaveCount(0);
  await good(page, "my-game-hidden");
  await page.getByRole("link", { name: "Show my results" }).click();
  await expect(page.getByText("1 winner in a row")).toBeVisible();
  for (const path of ["/race-picks/leaders", `/race-picks/day?${new URLSearchParams({ track, date: CHICAGO(0) })}`]) {
    await page.goto(path);
    await expect(page.getByRole("link", { name: "Show results" })).toBeVisible();
    await expect(page.getByRole("main").getByText(/\b10 points\b/)).toHaveCount(0);
    await page.getByRole("link", { name: "Show results" }).click();
    await expect(page.getByRole("main").getByText(/\b10 points\b/).first(), "what was hidden is really there").toBeVisible();
  }
  // Only me: nobody else finds my points or my pick.
  await pal.page.goto(`/race-picks/${id}`);
  await expect(pal.page.getByText("Members’ picks (1)")).toBeVisible();
  await pal.close();
});

test("a league: start it, a friend finds and joins it, and the table counts its own days", async ({ page, browser }) => {
  const track = newTrack(), name = `Sample League ${randomUUID().slice(0, 5)}`;
  const me = await signUp(page, "race-a"), pal = await another(browser, "race-b");
  await befriend(me.id, pal.id);
  await page.goto("/race-picks/leagues");
  await expect(page.getByText("You aren't in one yet")).toBeVisible();
  await page.getByRole("link", { name: "Start a league" }).click();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Four weeks" }).click();
  await expect(page.getByLabel("First day")).toHaveValue(CHICAGO(0));
  await page.getByLabel("How it is played").selectOption("points");
  await page.getByLabel("Anyone on HorseGPT can find it and join").check();
  await good(page, "league-new");
  await page.getByRole("button", { name: "Start the league" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  const at = new URL(page.url()).pathname;

  await pal.page.goto("/race-picks/leagues");
  await pal.page.getByRole("link", { name: new RegExp(name) }).click();
  await pal.page.getByRole("button", { name: "Join" }).click();
  await pal.page.goto(at);
  await expect(pal.page.getByRole("list", { name: "League table" }).getByRole("listitem")).toHaveCount(2);

  const id = await addRace(page, track);
  await pickWinner(pal.page, id, "1 Sample Dancer");
  await run(id);
  await typeResults(page, id, ["1 Sample Dancer"]);
  await pal.page.goto(at);
  await expect(pal.page.getByRole("list", { name: "League table" }).getByRole("listitem").first()).toContainText("5 points");
  await good(pal.page, "league");
  await pal.page.getByRole("link", { name: "Open the group" }).click();
  await expect(pal.page.getByRole("heading", { level: 1, name })).toBeVisible();
  await pal.close();
});

test("a fan club shows where its horse runs next, a watch party opens that day's races, and an invite-only one stays out of sight", async ({ page, browser }) => {
  const track = newTrack(), horse = `Sample Star ${randomUUID().slice(0, 5)}`;
  await signUp(page, "race-a");
  const pal = await another(browser, "race-b");
  const id = await addRace(page, track);
  await sql(`insert into horsegpt.race_entries (card_id, program_no, horse_name) values ($1, '9', $2)`, [id, horse]);
  await page.goto("/race-picks/leagues/new?kind=club");
  await page.getByLabel("Name", { exact: true }).fill(`${horse} fans`);
  await page.getByLabel("Name of the horse or rider").fill(horse.toUpperCase());
  await page.getByRole("button", { name: "Start the fan club" }).click();
  await expect(page.getByRole("link", { name: new RegExp(`${track}, race 4`) })).toBeVisible();
  await good(page, "fan-club");
  const at = new URL(page.url()).pathname;
  await pal.page.goto(at);
  await expect(pal.page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(pal.page.getByText(`${horse} fans`)).toHaveCount(0);

  await page.goto(`/race-picks/day?${new URLSearchParams({ track, date: CHICAGO(1) })}`);
  await page.getByRole("link", { name: "Start a watch party" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Sample porch party");
  await page.getByRole("button", { name: "Start the watch party" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sample porch party" })).toBeVisible();
  await good(page, "watch-party");
  await page.getByRole("link", { name: "See that day’s races" }).click();
  await expect(page.getByRole("link", { name: new RegExp(`${track}, race 4`) })).toBeVisible();
  await pal.close();
});

test("home, filters and racing words; a followed horse comes first", async ({ page }) => {
  const me = await signUp(page, "race-a");
  const track = newTrack();
  await addRace(page, track);
  await sql(`insert into horsegpt.result_follows (user_id, kind, src, ref, name) values ($1, 'horse', 'any', 'sample-comet', 'Sample Comet')`, [me.id]);
  await page.goto("/race-picks");
  await expect(page.getByRole("region", { name: "Horses and riders you follow" }).getByText("Sample Comet is entered").first()).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(`${track}, race 4`) })).toBeVisible();
  await page.getByText("How points work").click();
  await expect(page.getByText("Winner: 5 points when your horse finishes first.")).toBeVisible();
  await good(page, "home");
  await page.getByRole("link", { name: "Not picked yet" }).click();
  await expect(page.getByRole("link", { name: new RegExp(`${track}, race 4`) })).toBeVisible();
  await page.getByRole("link", { name: "Racing words" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Racing words" })).toBeVisible();
  await good(page, "words");
});

test("the pick form reads right in Spanish, down to place and show", async ({ page, context, baseURL }) => {
  await signUp(page, "race-es");
  const track = `Sample Prado ${randomUUID().slice(0, 6)}`;
  const address = `/race-picks/${await addRace(page, track)}`;
  await context.addCookies([{ name: "hg_lang", value: "es", url: baseURL! }]);
  await page.goto(address);
  await expect(page.getByRole("button", { name: "Guardar mi pronóstico" })).toBeVisible();
  await expect(page.getByLabel("Primero o segundo", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Entre los tres", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Mostrar", { exact: true })).toHaveCount(0);
});
