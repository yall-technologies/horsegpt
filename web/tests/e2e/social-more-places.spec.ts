import { test, expect, type Page } from "@playwright/test";
import { sql } from "./helpers";
import { another, card, follow, good, post, seedPage, signUp, tag } from "./social-seed";

// Links, the map, alerts, notes, boosts, my time, the AI switch and recommendations on the real database.

test.describe.configure({ timeout: 120_000 }); // several members sign up in some tests

/** A made-up spot in the middle of the country, different each run so pins don't run together. */
const somewhere = () => ({ latitude: 34 + Math.random() * 9, longitude: -104 + Math.random() * 12 });
const at = async (page: Page, spot: { latitude: number; longitude: number }) => {
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation(spot);
};
const openLinks = (page: Page) => page.getByText("Links on my page and a code to scan").click();
async function fillLink(page: Page, n: number, words: string, address: string) {
  await page.getByLabel(`Words on link ${n}`, { exact: true }).fill(words);
  await page.getByLabel(`Address or phone number of link ${n}`, { exact: true }).fill(address);
}

test("links on my page: added, seen by a visitor, reordered, removed, with a code to scan", async ({ page, browser }) => {
  const me = await signUp(page, "linker"), path = `/members/${me.handle}`;
  await page.goto(path);
  await openLinks(page);
  await fillLink(page, 1, "Sample lessons", "example.test/lessons");
  await fillLink(page, 2, "Sample tack sale", "https://example.test/tack");
  await good(page, "links form");
  await page.getByRole("button", { name: "Save links" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await page.reload();
  await openLinks(page);
  await expect(page.getByRole("img", { name: /^Code that opens / })).toBeVisible();
  const visitor = await another(browser, "visitor");
  const links = visitor.page.getByRole("region", { name: /^Links from / }).getByRole("link");
  await visitor.page.goto(path);
  await expect(links).toHaveText(["Sample lessons", "Sample tack sale"]);
  await expect(links.first()).toHaveAttribute("href", "https://example.test/lessons");
  await expect(visitor.page.getByText("Links on my page and a code to scan")).toHaveCount(0);
  await good(visitor.page, "links on a page");
  await fillLink(page, 1, "Sample tack sale", "https://example.test/tack");
  await fillLink(page, 2, "Sample lessons", "https://example.test/lessons");
  await page.getByRole("button", { name: "Save links" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await visitor.page.reload();
  await expect(links).toHaveText(["Sample tack sale", "Sample lessons"]);
  await page.reload();
  await openLinks(page);
  await fillLink(page, 1, "", "");
  await page.getByRole("button", { name: "Save links" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await visitor.page.reload();
  await expect(links).toHaveText(["Sample lessons"]);
  await visitor.close();
});

test("a bad link address is refused in plain words and nothing is saved", async ({ page }) => {
  const me = await signUp(page, "badlink");
  await page.goto(`/members/${me.handle}`);
  await openLinks(page);
  for (const bad of ["javascript:alert(1)", "http://example.test", "not a web address"]) {
    await fillLink(page, 1, "Sample bad link", bad);
    await page.getByRole("button", { name: "Save links" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "A link must start with https://, or be a phone number for a call button." }), bad).toBeVisible();
  }
  expect(await sql(`select 1 from horsegpt.social_links where owner_id = $1`, [me.id])).toHaveLength(0);
});

test("a check-in shows on the map and under My places", async ({ page, browser }) => {
  await signUp(page, "mapper");
  const place = `Sample Arena ${tag()}`;
  await at(page, somewhere());
  await post(page, `At the arena ${tag()}`, async () => {
    await page.getByText("More for this post").click();
    await page.getByRole("button", { name: "Check in where I am" }).click();
    await expect(page.getByText("Checked in here")).toBeVisible();
    await page.getByText("Place, comments and timing", { exact: true }).click();
    await page.getByLabel(/Where/).fill(place);
  });
  await page.goto("/feed/map?show=mine");
  await expect(page.getByRole("list", { name: "My places" }).getByText(place)).toBeVisible();
  await good(page, "my places");
  const other = await another(browser, "maplooker");
  await other.page.goto("/feed/map");
  await expect(other.page.getByRole("button", { name: `Check-in: ${place}` })).toBeAttached({ timeout: 20_000 });
  await good(other.page, "map");
  await other.close();
});

test("near me: the phone's place lists a show close by with its miles", async ({ page }) => {
  const me = await signUp(page, "nearby");
  const spot = somewhere(), name = `Sample Nearby Show ${tag()}`;
  await sql(`insert into horsegpt.producer_applications (user_id, org_name, status) values ($1, 'Sample Producer', 'approved')`, [me.id]);
  // The database only lets a producer publish a show, so the seed speaks as this member.
  await sql(`with who as materialized (select set_config('request.jwt.claims', json_build_object('sub', $1::text, 'role', 'authenticated')::text, true) as me)
    insert into horsegpt.events (name, slug, starts_on, lat, lng, city, state, status)
    select $2, $3, current_date + 1, $4, $5, 'Sample Town', 'KS', 'published' from who where me is not null`, [me.id, name, `sample-${tag()}`, spot.latitude, spot.longitude]);
  await at(page, spot);
  await page.goto("/feed?show=near");
  const near = page.getByRole("region", { name: "On near you this week" });
  await expect(near.getByRole("button", { name: "Use where I am" })).toBeVisible();
  await expect(near.getByText(name)).toHaveCount(0);
  await near.getByRole("button", { name: "Use where I am" }).click();
  await expect(page).toHaveURL(/show=near&at=/);
  await expect(near.getByRole("link", { name: new RegExp(`${name}.*miles`) })).toBeVisible();
  await good(page, "near me");
  // Taken away again: shows left behind would pile up as pins on the map.
  await sql(`delete from horsegpt.events where name = $1`, [name]);
});

test("alerts near me: asks for a state, shows the Texas warning and none for another state", async ({ page }) => {
  const me = await signUp(page, "alerted");
  const state = (s: string | null) => sql(`update horsegpt.accounts set residence_state = $2 where user_id = $1`, [me.id, s]);
  await state(null);
  await page.goto("/feed/alerts");
  await expect(page.getByRole("heading", { name: "Which state are you in?" })).toBeVisible();
  await state("TX");
  await page.goto("/feed/alerts");
  await expect(page.getByRole("heading", { name: "Weather in TX" })).toBeVisible();
  await expect(page.getByText("Wind Advisory", { exact: true })).toBeVisible();
  await expect(page.getByText("Tie down loose tin and tarps.")).toBeVisible();
  await good(page, "alerts");
  await state("OH");
  await page.goto("/feed/alerts");
  await expect(page.getByRole("heading", { name: "Weather in OH" })).toBeVisible();
  await expect(page.getByText("No watches or warnings right now.")).toBeVisible();
  await expect(page.getByText("Wind Advisory")).toHaveCount(0);
});

test("a note on a post: written by one, voted useful by others, then it shows", async ({ page, browser }) => {
  const writer = await signUp(page, "noted"), noter = await another(browser, "noter");
  const fan = await another(browser, "notefan"), stranger = await another(browser, "notevoter");
  await follow(fan.id, writer.id);
  const id = await post(page, `The gate opens at six ${tag()}`), words = `It opens at seven this month ${tag()}`;
  await noter.page.goto(`/feed/${id}`);
  await noter.page.getByText("Something missing or wrong?").click();
  await noter.page.getByLabel("Add what readers should know").fill(words);
  await good(noter.page, "writing a note");
  await noter.page.getByRole("button", { name: "Add the note" }).click();
  await noter.page.reload();
  await noter.page.getByText("Something missing or wrong? (1)").click();
  await expect(noter.page.getByText("Waiting for more members to say it helps.")).toBeVisible();
  // Five yes votes are needed; three come from members already in the test database.
  const [note] = await sql<{ id: string }>(`select id from horsegpt.post_notes where post_id = $1`, [id]);
  await sql(`insert into horsegpt.post_note_votes (note_id, user_id, helpful) select $1, user_id, true from horsegpt.accounts where status = 'active' and user_id <> all($2::uuid[]) limit 3`,
    [note.id, [writer.id, noter.id, fan.id, stranger.id]]);
  for (const who of [fan, stranger]) {
    await who.page.goto(`/feed/${id}`);
    await who.page.getByText("Something missing or wrong? (1)").click();
    await who.page.getByRole("button", { name: "This helps" }).click();
    await expect.poll(async () => (await sql(`select 1 from horsegpt.post_note_votes where note_id = $1 and user_id = $2`, [note.id, who.id])).length).toBe(1);
  }
  await stranger.page.reload();
  const shown = stranger.page.getByRole("complementary", { name: "Added by members" });
  await expect(shown.getByText(words)).toBeVisible();
  await expect(shown.getByText(/Casey/)).toHaveCount(0);
  await good(stranger.page, "a note that shows");
  await noter.close(); await fan.close(); await stranger.close();
});

test("a boost: a member boosts a post once and can't do it again", async ({ page, browser }) => {
  await signUp(page, "boosted");
  const id = await post(page, `Sample clinic this spring ${tag()}`);
  await expect(page.getByRole("button", { name: /^Boost/ })).toHaveCount(0);
  const fan = await another(browser, "booster");
  await fan.page.goto(`/feed/${id}`);
  await fan.page.getByRole("button", { name: "Boost" }).click();
  await expect(fan.page.getByRole("button", { name: /^Boosted/ })).toBeDisabled();
  await fan.page.reload();
  await expect(fan.page.getByRole("button", { name: /^Boosted\s*1$/ })).toBeDisabled();
  await good(fan.page, "boosted post");
  expect(await sql(`select 1 from horsegpt.post_boosts where post_id = $1`, [id])).toHaveLength(1);
  await fan.close();
});

test("my time: a break reminder is kept and comes up after that long on the feed", async ({ page }) => {
  await signUp(page, "timekeeper");
  await page.goto("/feed/settings");
  await expect(page.getByRole("heading", { name: "My time on the feed" })).toBeVisible();
  await page.getByLabel("Remind me to take a break").selectOption("15");
  await page.locator("form", { has: page.getByLabel("Remind me to take a break") }).getByRole("button", { name: "Save" }).click();
  await expect.poll(async () => { await page.reload(); return page.getByLabel("Remind me to take a break").inputValue(); }).toBe("15");
  await good(page, "my time");
  await page.clock.install();
  await page.goto("/feed");
  await expect(page.getByRole("navigation", { name: "More of the feed" })).toBeVisible();
  const due = page.getByText("Time for the break you asked for.");
  await expect(due).toHaveCount(0);
  await expect.poll(async () => { await page.clock.runFor("05:00"); return due.count(); }, { timeout: 30_000 }).toBe(1);
  await page.getByRole("button", { name: "Keep going" }).click();
  await expect(due).toHaveCount(0);
});

test("with AI help off, there is no AI button on a new post, on a post or under Ask the posts", async ({ page, browser }) => {
  await signUp(page, "noai");
  const id = await post(page, `A long day at the sample barn ${tag()}`);
  const other = await another(browser, "noaireader");
  await page.goto("/feed/new");
  await page.getByLabel("Your post").fill("Some notes to tidy");
  await expect(page.getByRole("group", { name: "AI help" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Write it from my notes|Fix my spelling|Describe my photos/ })).toHaveCount(0);
  await other.page.goto(`/feed/${id}`);
  await expect(other.page.locator(`[data-post="${id}"]`)).toBeVisible();
  await expect(other.page.getByText("Translate or sum up")).toHaveCount(0);
  await page.goto("/feed/ask");
  await expect(page.getByRole("heading", { name: "AI help is switched off right now" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ask", exact: true })).toHaveCount(0);
  await good(page, "ask, switched off");
  await other.close();
});

test("a post marked as a recommendation shows under What members recommend", async ({ page, browser }) => {
  const me = await signUp(page, "recommender");
  const farm = await seedPage(me.id, `Sample Farrier ${tag()}`), words = `Great shoeing job ${tag()}`, plain = `Plain barn news ${tag()}`;
  await post(page, words, async () => {
    await page.getByRole("button", { name: "Tag horses, farms, businesses or events" }).click();
    await page.getByLabel("Tag horses, farms, businesses or other animals").fill(farm.name);
    await page.getByRole("listbox", { name: "Matches" }).getByRole("button", { name: new RegExp(farm.name) }).click();
    await page.getByText("More for this post").click();
    await page.getByLabel(/I recommend what I tagged/).check();
  });
  await expect(card(page, words).getByText("Recommends")).toBeVisible();
  await post(page, plain);
  const reader = await another(browser, "asking");
  await follow(reader.id, farm.id, "profile");
  await reader.page.goto("/feed/recommended");
  await expect(card(reader.page, words).getByText("Recommends")).toBeVisible();
  await expect(card(reader.page, plain)).toHaveCount(0);
  await good(reader.page, "recommended");
  await reader.close();
});
