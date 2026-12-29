// The rest of the second round: moving horses on the map, the land from the air, an announcement for one location, sharing a care sheet,
// yesterday in lines, the gear home, and who may make a priced chore repeat.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkA11y, expect, fillForm, fitsScreen, HAND, sql, test, windowFor } from "./kit";

test.describe.configure({ mode: "serial" });
test.use({ file: "day-and-land" });
const TILE = readFileSync(join(__dirname, "../../../public/logo-48.png"));
const place = async (barn: string, owner: string, name: string, kind = "stall") => (await sql<{ id: string }>("insert into horsegpt.barn_places (barn_id, created_by, kind, name) values ($1, $2, $3, $4) returning id", [barn, owner, kind, name]))[0]!.id;
const livesIn = async (barn: string, horse: string) => (await sql<{ name: string }>(
  "select p.name from horsegpt.place_assignments s join horsegpt.barn_places p on p.id = s.place_id join horsegpt.animals a on a.id = s.animal_id where s.barn_id = $1 and a.barn_name = $2 and (s.ends_on is null or s.ends_on > current_date)", [barn, horse])).map((r) => r.name);

test("a horse moves on the barn map by dragging, or by a tap and a place from the list", async ({ owner: page, ranch }, info) => {
  await place(ranch.barn, ranch.owner, "Stall 2"); await place(ranch.barn, ranch.owner, "Stall 10");
  await page.goto("/barn/places");
  const map = page.getByRole("group", { name: "Barn map" });
  const chip = (within = page.locator("body")) => within.getByRole("button", { name: "Pepper", exact: true });
  await page.getByRole("group", { name: "Not in a place" }).scrollIntoViewIfNeeded();
  await chip(page.getByRole("group", { name: "Not in a place" })).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Stall 2/ }).click();
  await expect(chip(map.getByRole("group", { name: "Stall 2" }))).toBeVisible();
  await expect.poll(() => livesIn(ranch.barn, "Pepper")).toEqual(["Stall 2"]);
  if (info.project.name === "laptop") {
    // The answer pushes the map down a line, so measure once it is there.
    await expect(page.getByText("Moved.", { exact: true })).toBeVisible();
    const from = (await chip(map).boundingBox())!, to = (await map.getByRole("button", { name: /^Stall 10/ }).boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height - 8, { steps: 8 });
    await page.mouse.up();
    await expect(chip(map.getByRole("group", { name: "Stall 10" }))).toBeVisible();
    await expect.poll(() => livesIn(ranch.barn, "Pepper")).toEqual(["Stall 10"]);
  }
  await checkA11y(page, "stalls and pastures");
  await fitsScreen(page);
});

test("a pasture drawn on the aerial picture keeps its shape and its acres", async ({ owner: page, ranch }) => {
  await page.route("https://basemap.nationalmap.gov/**", (r) => r.fulfill({ body: TILE, contentType: "image/png", headers: { "access-control-allow-origin": "*" } }));
  const [site] = await sql<{ id: string }>("insert into horsegpt.barn_sites (barn_id, created_by, name, lat, lng) values ($1, $2, 'Home place', 39.74, -104.99) returning id", [ranch.barn, ranch.owner]);
  const field = await place(ranch.barn, ranch.owner, "West pasture", "pasture");
  await sql("update horsegpt.barn_places set site_id = $2 where id = $1", [field, site!.id]);
  await page.goto(`/barn/places/${field}`);
  const air = page.getByRole("region", { name: "Aerial picture. Tap each corner of the fence." });
  await expect(air.getByRole("button", { name: "Zoom in" })).toBeVisible();
  await expect(air.getByText("USGS The National Map")).toBeVisible();
  for (const [x, y] of [[80, 120], [240, 120], [240, 300], [80, 300]]) await air.locator("canvas").click({ position: { x: x!, y: y! } });
  await expect(page.getByText(/^[\d.]+ acres, [\d,]+ feet of fence$/)).toBeVisible();
  await page.getByRole("button", { name: "Save this shape" }).click();
  await expect.poll(async () => (await sql<{ n: number }>("select coalesce(jsonb_array_length(outline::jsonb), 0) n from horsegpt.barn_places where id = $1", [field]))[0]!.n).toBe(4);
  await page.goto("/barn/locations");
  await page.getByText("See it from the air").first().click();
  await expect(page.getByRole("region", { name: "Aerial picture of your areas" }).getByText("West pasture")).toBeVisible();
  await checkA11y(page, "locations with the aerial picture open");
  await fitsScreen(page);
});

test("an announcement for one location skips staff who work at another", async ({ browser, owner: page, ranch }, info) => {
  await sql("insert into horsegpt.barn_sites (barn_id, created_by, name) values ($1, $2, 'Home place')", [ranch.barn, ranch.owner]);
  const [far] = await sql<{ id: string }>("insert into horsegpt.barn_sites (barn_id, created_by, name) values ($1, $2, 'North place') returning id", [ranch.barn, ranch.owner]);
  await sql("insert into horsegpt.barn_member_cards (barn_id, user_id, created_by, site_ids) values ($1, $2, $3, array[$4::uuid]) on conflict (barn_id, user_id) do update set site_ids = excluded.site_ids", [ranch.barn, ranch.hand, ranch.owner, far!.id]);
  await page.goto(`/barn-announcements?barn=${ranch.barn}`);
  const send = async (where: string, title: string) => {
    await page.getByLabel("Which location?").selectOption({ label: where });
    await page.getByRole("radio", { name: /everyone/i }).check({ force: true });
    await page.getByLabel("Title").fill(title);
    await page.getByLabel("Message").fill("Until noon.");
    await page.getByRole("button", { name: /^Send/ }).click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  };
  await send("Home place", "Water is off at home");
  await send("North place", "Hay comes to the north");
  await expect(page.getByText("North place", { exact: true }).last()).toBeVisible();
  const hand = await windowFor(browser, HAND, ranch.barn, info.project.use);
  await hand.goto(`/barn-announcements?barn=${ranch.barn}`);
  await expect(hand.getByRole("heading", { name: "Hay comes to the north" })).toBeVisible();
  await expect(hand.getByText("Water is off at home")).toHaveCount(0);
  await hand.context().close();
});

test("a care sheet link opens for somebody who isn't signed in, and carries no barn notes", async ({ browser, owner: page, ranch }) => {
  const [pepper] = await sql<{ id: string }>("select id from horsegpt.animals where farm_id = $1 and barn_name = 'Pepper'", [ranch.barn]);
  await page.goto(`/barn/horses/${pepper!.id}`);
  const box = page.locator("details", { hasText: "Going to a clinic or another barn?" });
  await box.locator("summary").click();
  await box.getByRole("button", { name: "Make the link" }).click();
  await expect(box.getByText("There is nothing on this horse's sheet to share yet.")).toBeVisible();
  await sql("insert into horsegpt.barn_horse_cards (barn_id, animal_id, created_by, handling) values ($1, $2, $3, 'Kicks when tied') on conflict (barn_id, animal_id) do update set handling = excluded.handling", [ranch.barn, pepper!.id, ranch.owner]);
  await box.getByLabel("Works for").selectOption({ label: "1 day" });
  await box.getByRole("button", { name: "Make the link" }).click();
  await expect(box.getByText(/^The link is ready and works until/)).toBeVisible();
  const url = await box.getByRole("textbox").inputValue();
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(url);
  await expect(stranger.getByText("Kicks when tied")).toBeVisible();
  await expect(stranger.getByText("Pepper: feed and care sheet").first()).toBeVisible();
  // It is listed with the horse's other links on its report, where it can be taken back.
  await box.getByRole("link", { name: "See your links or take one back" }).click();
  await expect(page).toHaveURL(new RegExp(`/care/${pepper!.id}/report`));
  const links = page.locator("#links");
  await expect(links.getByText("Feed and care sheet", { exact: true })).toBeVisible();
  await expect(links.getByText(/^Opened/)).toBeVisible();
  await links.getByRole("button", { name: /^Take it back.*Feed and care sheet$/ }).click();
  await expect(links.getByText("Ended", { exact: true })).toBeVisible();
  expect((await stranger.goto(url))?.status()).toBe(404);
  await expect(stranger.getByText("Kicks when tied")).toHaveCount(0);
  await stranger.context().close();
});

test("staff who may edit but not see health records don't get the care sheet link", async ({ browser, ranch }, info) => {
  const may = (health: boolean) => sql("update horsegpt.barn_members set can_edit = true, can_see_health = $3 where barn_id = $1 and user_id = $2", [ranch.barn, ranch.hand, health]);
  const [pepper] = await sql<{ id: string }>("select id from horsegpt.animals where farm_id = $1 and barn_name = 'Pepper'", [ranch.barn]);
  await may(true);
  const hand = await windowFor(browser, HAND, ranch.barn, info.project.use);
  await hand.goto(`/barn/horses/${pepper!.id}`);
  await expect(hand.getByText("Going to a clinic or another barn?")).toBeVisible();
  await may(false);
  await hand.reload();
  await expect(hand.getByRole("button", { name: "Care sheet for Pepper" }).or(hand.getByRole("heading", { name: "Care sheet" })).first()).toBeVisible();
  await expect(hand.getByText("Going to a clinic or another barn?")).toHaveCount(0);
  await may(true);
  await hand.context().close();
});

test("yesterday shows what was missed, and the gear page what needs a look", async ({ owner: page, ranch }) => {
  await sql("insert into horsegpt.barn_repairs (barn_id, created_by, title, created_at) values ($1, $2, 'Broken gate latch', now() - interval '1 day')", [ranch.barn, ranch.owner]);
  await sql("insert into horsegpt.equipment (barn_id, created_by, kind, kind_key, name, state) values ($1, $2, 'other', 'tractor', 'Old tractor', 'repair')", [ranch.barn, ranch.owner]);
  // The evening feeding was there yesterday. The night one was set up today, so it wasn't missed.
  await sql("insert into horsegpt.feed_plans (animal_id, created_by, feeding_time, created_at) select id, $2, t, made from (values ('evening', now() - interval '2 days'), ('night', now())) v(t, made), horsegpt.animals where farm_id = $1 and barn_name = 'Pepper'", [ranch.barn, ranch.owner]);
  await page.goto("/barn/whiteboard");
  await expect(page.getByText("Broken gate latch").first()).toBeVisible();
  await expect(page.getByText("0 of 1 fed. Not ticked: Pepper (Evening)").first()).toBeVisible();
  await page.getByRole("link", { name: "Print or pick a day" }).click();
  await expect(page).toHaveURL(/report=day/);
  const row = page.getByRole("list", { name: "What happened that day" });
  await expect(row).toContainText("Repairs reported");
  await expect(row).toContainText("Broken gate latch");
  await page.getByLabel("Day", { exact: true }).fill(new Date(Date.now() - 9 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Chicago" }));
  await page.getByRole("button", { name: "Show", exact: true }).click();
  await expect(page.getByText("Nothing was set up or written down for this day.")).toBeVisible();
  await checkA11y(page, "one day report");
  await page.goto("/barn/machines");
  await expect(page.getByRole("list", { name: "Needs attention" })).toContainText("Old tractor");
  await expect(page.getByRole("list", { name: "Needs attention" })).toContainText("Being repaired");
  await checkA11y(page, "gear");
  await fitsScreen(page);
});

test("somebody without money access can't make a priced chore repeat, and reads why", async ({ browser, ranch }, info) => {
  await sql("update horsegpt.barn_members set can_edit = true, can_see_money = false where barn_id = $1 and user_id = $2", [ranch.barn, ranch.hand]);
  const [chore] = await sql<{ id: string }>("insert into horsegpt.calendar_events (barn_id, area_code, kind, title, starts_at, tz, visibility, created_by) values ($1, 'barn', 'chore', 'Body clip Clover', now() + interval '1 day', 'America/Chicago', 'shared', $2) returning id", [ranch.barn, ranch.owner]);
  await sql("insert into horsegpt.chore_details (barn_id, event_id, client_user_id, charge_cents, created_by) values ($1, $2, $3, 900, $4)", [ranch.barn, chore!.id, ranch.boarder, ranch.owner]);
  const hand = await windowFor(browser, HAND, ranch.barn, info.project.use);
  await hand.goto("/barn/team?tab=chores");
  const card = hand.getByRole("listitem").filter({ hasText: "Body clip Clover" }).first();
  await card.getByRole("button", { name: "Edit chore: Body clip Clover" }).click();
  const form = card.getByRole("form", { name: "Edit Body clip Clover" });
  await form.getByLabel("Repeats").selectOption({ label: "Every day" });
  await form.getByRole("button", { name: /^Save/ }).click();
  await expect(hand.getByText("This chore has a price, so only somebody with money access can change how often it repeats.")).toBeVisible();
  expect((await sql<{ f: string }>("select repeat_freq f from horsegpt.calendar_events where id = $1", [chore!.id]))[0]!.f).toBe("none");
  await hand.context().close();
});
