import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, sql } from "./helpers";
import { signUp } from "./social-seed";

// Admin switches Race picks off (app_racing_fan): every page closes, a form that was already open saves nothing, and on again brings everything back.
// The switch is for everybody, so it always goes back on.
const flip = (on: boolean) => sql(`update horsegpt.feature_flags set enabled = $1 where key = 'app_racing_fan'`, [on]);
test.afterAll(async () => { await flip(true); });

const NOTE = "Race picks is switched off right now", SAVED = "Everything you saved is kept.";

test("off closes Race picks and Fan games, open forms included, and on brings the picks back", async ({ page, context, baseURL }) => {
  test.slow();
  const track = `Sample Downs ${randomUUID().slice(0, 5)}`, shot = (n: string) => page.screenshot({ path: `/tmp/race-switch-${n}-${test.info().project.name}.png`, fullPage: true });
  const me = await signUp(page, "race-off");
  const [{ id }] = await sql<{ id: string }>(`insert into horsegpt.race_cards (track, race_date, race_no, surface, created_by, starts_at) values ($1, (now() + interval '1 day')::date, 4, 'dirt', $2, now() + interval '1 day') returning id`, [track, me.id]);
  await sql(`insert into horsegpt.race_entries (card_id, program_no, horse_name) values ($1, '1', 'Sample Dancer'), ($1, '2', 'Sample Comet')`, [id]);
  await page.goto(`/race-picks/${id}`);
  await page.getByLabel("Win", { exact: true }).selectOption({ label: "1 Sample Dancer" });
  await page.getByRole("button", { name: "Save my pick" }).click();
  await expect(page.getByText("Your pick is saved.")).toBeVisible();
  const picks = () => sql<{ horse_name: string }>(`select e.horse_name from horsegpt.race_picks p join horsegpt.race_entries e on e.id = p.win_entry where p.user_id = $1`, [me.id]);

  // One tab has the pick form open and one has the add-a-race form filled in when the switch goes off.
  await page.goto(`/race-picks/${id}`);
  await page.getByLabel("Win", { exact: true }).selectOption({ label: "2 Sample Comet" });
  const adding = await context.newPage();
  await adding.goto("/race-picks/new");
  await adding.getByLabel("Track").fill(track);
  await adding.getByLabel("Race number").fill("5");
  await adding.getByLabel("Date", { exact: true }).fill(new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10));
  await adding.getByLabel("Horses in the race").fill("1, Sample Dust\n2, Sample Moon");
  await flip(false);
  await page.getByRole("button", { name: "Update my pick" }).click();
  await expect(page.getByText(SAVED).or(page.getByText(NOTE)).first()).toBeVisible();
  await shot("form");
  await adding.getByRole("button", { name: "Save race" }).click();
  await expect(adding.getByText(SAVED).or(adding.getByText(NOTE)).first()).toBeVisible();
  await adding.close();
  expect((await picks()).map((p) => p.horse_name)).toEqual(["Sample Dancer"]);
  expect((await sql(`select 1 from horsegpt.race_cards where track = $1`, [track])).length).toBe(1);

  for (const p of [`/${id}`, "", "/new", "/day", "/leaders", "/me", "/leagues", "/leagues/new", "/shows", "/words"].map((x) => `/race-picks${x}`).concat("/fan")) {
    await page.goto(p);
    await expect(page.getByText(NOTE), p).toBeVisible();
    await expect(page.getByText("HorseGPT doesn’t take bets."), p).toBeVisible();
    await expect(page.getByText("Your picks, points and leagues are kept. Check back soon."), p).toBeVisible();
    await expect(page.getByText(track), p).toHaveCount(0);
    expect(await page.content(), `${p} sends nothing about the race`).not.toContain("Sample Dancer");
  }
  await checkA11y(page, "race-picks-off");
  await shot("off");
  for (const f of ["/race-picks/me/csv", `/race-picks/${id}/ics`]) {
    const r = await page.request.get(f);
    expect(r.status(), f).toBe(503);
    expect(await r.text()).toContain(NOTE);
  }
  await context.addCookies([{ name: "hg_lang", value: "es", url: baseURL! }]);
  await page.goto("/race-picks");
  await expect(page.getByText("Los pronósticos de carreras están apagados por ahora")).toBeVisible();
  await expect(page.getByText("Tus pronósticos, puntos y ligas se conservan. Vuelve pronto.")).toBeVisible();
  await shot("off-es");
  await context.addCookies([{ name: "hg_lang", value: "en", url: baseURL! }]);

  await flip(true);
  await page.goto(`/race-picks/${id}`);
  await expect(page.getByRole("heading", { level: 1, name: `${track}, race 4` })).toBeVisible();
  await expect(page.getByLabel("Win", { exact: true }).locator("option:checked")).toHaveText("1 Sample Dancer");
  await shot("on-again");
});
