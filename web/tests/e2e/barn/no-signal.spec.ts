// Barn work with no signal: ticks, hours and stock are kept on the phone, survive closing the page, and land once when the signal is back.
import type { Page } from "@playwright/test";
import { SEED_MEMBER } from "../../fixtures/seed";
import { checkA11y, expect, fillForm, fitsScreen, HAND, sql, test, windowFor } from "./kit";

test.describe.configure({ mode: "serial" });
test.use({ file: "no-signal" });
const waiting = (page: Page) => page.getByTestId("barn-waiting");
const offline = (page: Page, off: boolean) => page.context().setOffline(off);
const back = async (page: Page) => {
  await offline(page, false);
  await expect(page.getByText("Signal is back. What this phone kept is saved now.")).toBeVisible({ timeout: 20_000 });
  await expect(waiting(page)).toHaveCount(0);
};
const feedPlan = async (barn: string, horse: string, time = "morning") => (await sql<{ id: string }>(
  "insert into horsegpt.feed_plans (animal_id, feeding_time, created_by, audience) select id, $3, owner_id, 'shared' from horsegpt.animals where farm_id = $1 and barn_name = $2 returning id", [barn, horse, time]))[0]!.id;

test("a feed ticked with no signal shows as done, stays after a reload, and saves once the signal is back", async ({ owner: page, ranch }) => {
  const plan = await feedPlan(ranch.barn, "Pepper");
  await sql("insert into horsegpt.feed_items (plan_id, kind, product, amount, unit, created_by) values ($1, 'grain', 'Senior feed', 2, 'scoops', $2)", [plan, ranch.owner]);
  const ticks = async () => (await sql("select 1 from horsegpt.feed_ticks where plan_id = $1", [plan])).length;
  await page.goto("/barn/feed");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  const box = page.getByRole("checkbox", { name: /Pepper/ }).first();
  await expect(box).toBeVisible();
  await offline(page, true);
  await expect(page.getByText(/^No signal\. Keep working/)).toBeVisible();
  await box.click();
  await expect(waiting(page)).toHaveText("1 waiting to send");
  await expect(box).toBeChecked();
  expect(await ticks()).toBe(0);
  await page.reload();
  await expect(waiting(page)).toHaveText("1 waiting to send");
  await expect(page.getByRole("checkbox", { name: /Pepper/ }).first()).toBeChecked();
  await checkA11y(page, "feed board with no signal");
  await fitsScreen(page);
  await back(page);
  expect(await ticks()).toBe(1);
  await expect(page.getByRole("checkbox", { name: /Pepper/ }).first()).toBeChecked();
});

test("a feeding kept overnight isn't ticked the next morning, and each day saves on its own", async ({ owner: page, ranch }) => {
  const plan = await feedPlan(ranch.barn, "Pepper", "evening");
  await page.goto("/barn/feed");
  const box = page.getByRole("region", { name: "Evening" }).getByRole("checkbox", { name: /Pepper/ });
  await expect(box).toBeVisible();
  await offline(page, true);
  await box.click();
  await expect(box).toBeChecked();
  // Last night's tick is still on the phone, and it is now the day after.
  const [last, today] = await page.evaluate((id) => {
    const list = JSON.parse(localStorage.getItem("barn-waiting") ?? "[]") as { target: string; day: string; at: string }[];
    const w = list.find((x) => x.target === `feed:${id}`)!, was = w.day, d = new Date(`${was}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    w.day = d.toISOString().slice(0, 10);
    w.at = new Date(Date.now() - 86_400_000).toISOString();
    localStorage.setItem("barn-waiting", JSON.stringify(list));
    return [w.day, was];
  }, plan);
  await page.reload();
  await expect(waiting(page)).toHaveText("1 waiting to send");
  await expect(box).not.toBeChecked();
  await box.click();
  await expect(box).toBeChecked();
  await expect(waiting(page)).toHaveText("2 waiting to send");
  await back(page);
  expect((await sql<{ d: string }>("select on_date::text d from horsegpt.feed_ticks where plan_id = $1 order by 1", [plan])).map((r) => r.d)).toEqual([last, today]);
});

test("a page saved on an earlier day shows none of that day's work as today's", async ({ browser, ranch }, info) => {
  const TODAY = "(now() at time zone 'America/Chicago')::date";
  const [group] = await sql<{ id: string }>("insert into horsegpt.turnout_groups (barn_id, name, animal_ids, created_by) select $1, 'Overnight group', array_agg(id), $2 from horsegpt.animals where farm_id = $1 returning id", [ranch.barn, ranch.owner]);
  await sql(`insert into horsegpt.turnout_ticks (barn_id, group_id, on_date, out_at, in_at, created_by) values ($1, $2, ${TODAY}, now(), now(), $3)`, [ranch.barn, group!.id, ranch.owner]);
  const [list] = await sql<{ id: string }>("insert into horsegpt.checklists (barn_id, created_by, name, items) values ($1, $2, 'Overnight round', $3) returning id", [ranch.barn, ranch.owner, JSON.stringify([{ key: "look", label: "Look every horse over", perHorse: true }])]);
  await sql(`insert into horsegpt.checklist_ticks (checklist_id, item_key, on_date, done_by) select $1, 'look_h' || right(replace(id::text, '-', ''), 12), ${TODAY}, $3 from horsegpt.animals where farm_id = $2 and barn_name = 'Pepper'`, [list!.id, ranch.barn, ranch.owner]);
  const page = await windowFor(browser, SEED_MEMBER, ranch.barn, info.project.use);
  const round = page.getByRole("button", { name: /^Look every horse over/ });
  await page.goto("/barn/turnout");
  await expect(page.getByText("Back in", { exact: true })).toBeVisible();
  await page.goto("/barn/checklists");
  await expect(round).toContainText("1 of");
  // The phone's clock says tomorrow, and the page is still today's.
  await page.clock.setFixedTime(Date.now() + 86_400_000);
  await page.reload();
  await expect(page.getByText(/^This page was saved on an earlier day/)).toBeVisible();
  await expect(round).toContainText("0 of");
  await page.goto("/barn/turnout");
  await expect(page.getByRole("button", { name: "They're out: Overnight group" })).toBeVisible();
  await expect(page.getByText("Back in", { exact: true })).toHaveCount(0);
  await page.context().close();
});

test("a barn hand clocks in and out with no signal, and both times are kept", async ({ browser, ranch }, info) => {
  const page = await windowFor(browser, HAND, ranch.barn, info.project.use);
  await page.goto("/barn/team?tab=hours");
  const clock = page.getByLabel("Time clock");
  await expect(clock.getByText("You are clocked out.")).toBeVisible();
  await offline(page, true);
  await clock.getByRole("button", { name: "Clock in" }).click();
  await expect(clock.getByText("This phone has you clocked in at")).toBeVisible();
  await clock.getByRole("button", { name: "Clock out" }).click();
  await expect(clock.getByText("This phone has you clocked out at")).toBeVisible();
  await expect(waiting(page)).toHaveText("2 waiting to send");
  await back(page);
  const rows = await sql<{ out: boolean; why: string }>("select clock_out is not null as out, away_why as why from horsegpt.time_entries where barn_id = $1 and user_id = $2", [ranch.barn, ranch.hand]);
  expect(rows).toEqual([{ out: true, why: "No signal: the time came from the phone" }]);
  await page.context().close();
});

test("stock used with no signal comes off once", async ({ owner: page, ranch }) => {
  const [hay] = await sql<{ id: string }>("insert into horsegpt.inventory_items (created_by, barn_id, kind, name, unit, on_hand) values ($1, $2, 'hay', 'Grass hay', 'bales', 40) returning id", [ranch.owner, ranch.barn]);
  await page.goto("/barn/stock");
  await expect(page.getByRole("button", { name: "Used or moved: Grass hay" })).toBeVisible();
  await offline(page, true);
  await fillForm(page, "Used or moved: Grass hay", { "What happened": "Used", "How much": "6" }, "Save", "No signal. It's kept on this phone and sends when you're back.");
  await expect(waiting(page)).toHaveText("1 waiting to send");
  await back(page);
  expect((await sql<{ n: number }>("select on_hand::int n from horsegpt.inventory_items where id = $1", [hay!.id]))[0]!.n).toBe(34);
});

test("work that can't be saved any more says why, and can be left out", async ({ owner: page, ranch }) => {
  const plan = await feedPlan(ranch.barn, "Ace");
  await page.goto("/barn/feed");
  await expect(page.getByRole("checkbox", { name: /Ace/ }).first()).toBeVisible();
  await offline(page, true);
  await page.getByRole("checkbox", { name: /Ace/ }).first().click();
  await expect(waiting(page)).toHaveText("1 waiting to send");
  await sql("delete from horsegpt.feed_plans where id = $1", [plan]);
  await offline(page, false);
  const refused = page.getByRole("region", { name: "These didn't save" });
  await expect(refused).toContainText("Ace", { timeout: 20_000 });
  await refused.getByRole("button", { name: /^Leave it out/ }).click();
  await expect(refused).toHaveCount(0);
});
