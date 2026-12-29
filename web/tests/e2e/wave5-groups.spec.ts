import { test, expect, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, signUpMember, sql } from "./helpers";

// Wave 5 groups flows on the real database: clubs (join, posts, group chat, non-members locked out), barn
// announcements to clients, fantasy picks and leaderboard from seeded official results, and Meet (two adults opt in
// and match; a member under 18 never sees Meet). Each test signs up its own members through the app; the producer
// and barn data are made straight in the test database with made-up "Sample" names.

async function idOf(email: string): Promise<string> {
  const [r] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  return r.id;
}
// A member made in the database (never signs in), e.g. a show producer.
async function seedMember(first: string): Promise<string> {
  const email = `${first.toLowerCase()}-${randomUUID().slice(0, 8)}@example.test`;
  const [inv] = await sql<{ code: string }>(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  const id = randomUUID();
  await sql(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: inv.code, first_name: first, last_name: "Sample", residence_state: "UT", is_18_plus: true }]);
  return id;
}
async function another(browser: Browser, tag: string): Promise<{ page: Page; email: string; close: () => Promise<void> }> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const email = await signUpMember(page, tag);
  return { page, email, close: () => ctx.close() };
}
// Admin's switch for Meet starts off.
const meetSwitch = (on: boolean) => sql(`update horsegpt.feature_flags set enabled = $1 where key = 'app_meet'`, [on]);
test.afterAll(async () => { await meetSwitch(false); });
const uuidOk = (v: string) => /^[0-9a-f-]{36}$/.test(v);

test("start a club; a second member joins, posts and chats; a non-member can't read either", async ({ page, browser }) => {
  await signUpMember(page, "clubowner");
  // The phone and laptop runs share one database and send the same words; count only this run's message below.
  await sql(`delete from horsegpt_lockbox.group_messages where body = 'Who is hauling Saturday?'`);
  const name = `Sample E2E Club ${randomUUID().slice(0, 6)}`;
  await page.goto("/groups");
  await checkA11y(page, "groups-empty");
  await page.goto("/groups/new");
  await page.getByLabel("Group name").fill(name);
  await page.getByLabel(/Anyone can join/).check();
  await page.getByLabel("Donation page link (optional)").fill("https://example.org/sample-give");
  await checkA11y(page, "groups-new");
  await page.getByRole("button", { name: "Start the group" }).click();
  await expect(page).toHaveURL(/\/groups\/sample-e2e-club-[a-z0-9-]+$/);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(page.getByRole("link", { name: /Donate on their own page/ })).toHaveAttribute("href", "https://example.org/sample-give");
  const url = new URL(page.url()).pathname;
  await page.getByLabel("Write a post for the group").fill("Practice is Tuesday at six. Bring a halter.");
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page.getByText("Practice is Tuesday at six. Bring a halter.")).toBeVisible();
  await checkA11y(page, "group-page");

  const b = await another(browser, "clubjoiner");
  await b.page.goto(url);
  await expect(b.page.getByRole("heading", { name: "Join to see posts and the group chat" })).toBeVisible();
  await b.page.getByRole("button", { name: "Join group" }).click();
  await expect(b.page.getByRole("link", { name: "Open group chat" })).toBeVisible();
  await expect(b.page.getByText("Practice is Tuesday at six.")).toBeVisible();
  await b.page.getByLabel("Write a post for the group").fill("Count me in for Tuesday.");
  await b.page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(b.page.getByText("Count me in for Tuesday.")).toBeVisible();
  await b.page.getByRole("link", { name: "Open group chat" }).click();
  await expect(b.page).toHaveURL(new RegExp(`${url}/chat$`));
  await b.page.getByLabel("Write a message to the group").fill("Who is hauling Saturday?");
  await b.page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(b.page.getByText("Who is hauling Saturday?")).toBeVisible();
  await checkA11y(b.page, "group-chat");
  await b.close();

  await page.goto(`${url}/chat`);
  await expect(page.getByText("Who is hauling Saturday?")).toBeVisible();
  await expect(page.locator("summary", { hasText: "Report" }).first()).toBeVisible();

  const c = await another(browser, "outsider");
  await c.page.goto(url);
  await expect(c.page.getByRole("heading", { name: "Join to see posts and the group chat" })).toBeVisible();
  await expect(c.page.getByText("Count me in for Tuesday.")).toHaveCount(0);
  await c.page.goto(`${url}/chat`);
  await expect(c.page.getByRole("heading", { name: "The group chat is for members" })).toBeVisible();
  await expect(c.page.getByText("Who is hauling Saturday?")).toHaveCount(0);
  await checkA11y(c.page, "group-chat-locked");
  await c.close();
  // the bodies sit in the private lockbox
  const [row] = await sql<{ n: string }>(`select count(*) n from horsegpt_lockbox.group_messages where body = 'Who is hauling Saturday?'`);
  expect(Number(row.n)).toBe(1);
});

test("barn owner sends an announcement to clients; the client reads it, an outsider doesn't", async ({ page, browser }) => {
  const ownerEmail = await signUpMember(page, "barnowner");
  const owner = await idOf(ownerEmail);
  const slug = `sample-barn-${randomUUID().slice(0, 8)}`;
  const [barn] = await sql<{ id: string }>(`insert into horsegpt.profiles (owner_id, kind, slug, name) values ($1, 'farm', $2, 'Sample Creek Barn') returning id`, [owner, slug]);
  const client = await another(browser, "barnclient");
  await sql(`insert into horsegpt.barn_members (barn_id, user_id, role, accepted_at) values ($1, $2, 'client', now())`, [barn.id, await idOf(client.email)]);

  await page.goto("/barn-announcements");
  await expect(page.getByRole("heading", { name: "New announcement" })).toBeVisible();
  await page.getByLabel("Clients only").check();
  await page.getByLabel("Title", { exact: true }).fill("Farrier on Tuesday");
  await page.getByLabel("Message", { exact: true }).fill("Have horses in by 7:30, please.");
  await checkA11y(page, "announce-form");
  await page.getByRole("button", { name: "Send announcement" }).click();
  await expect(page.getByText(/^Sent\. Everyone it/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Farrier on Tuesday" })).toBeVisible();

  await client.page.goto("/barn-announcements");
  await expect(client.page.getByRole("heading", { name: "Farrier on Tuesday" })).toBeVisible();
  await expect(client.page.getByText("Have horses in by 7:30, please.")).toBeVisible();
  await expect(client.page.getByRole("heading", { name: "New announcement" })).toHaveCount(0);
  await checkA11y(client.page, "announcements-client");
  const [n] = await sql<{ n: string }>(`select count(*) n from horsegpt.notifications where user_id = $1 and kind = 'barn_announcement'`, [await idOf(client.email)]);
  expect(Number(n.n)).toBe(1);
  await client.close();

  const out = await another(browser, "barnoutsider");
  await out.page.goto("/barn-announcements");
  await expect(out.page.getByRole("heading", { name: "No announcements yet" })).toBeVisible();
  await expect(out.page.getByText("Farrier on Tuesday")).toHaveCount(0);
  await out.close();
});

test("fantasy: pick a stable before the show; official results give points on the leaderboard", async ({ page }) => {
  const producer = await seedMember("Producer");
  const evSlug = `sample-classic-${randomUUID().slice(0, 8)}`;
  const evName = `Sample Fall Classic ${evSlug.slice(-4)}`;
  if (!uuidOk(producer)) throw new Error("bad id");
  // events are published only by approved producers; seed straight in (show office data), triggers off for this insert
  await sql(`set session_replication_role = replica;
    insert into horsegpt.events (owner_id, name, slug, starts_on, status) values ('${producer}', '${evName}', '${evSlug}', current_date + 7, 'published');
    set session_replication_role = origin;`);
  const [ev] = await sql<{ id: string }>(`select id from horsegpt.events where slug = $1`, [evSlug]);
  const [cls] = await sql<{ id: string }>(`insert into horsegpt.classes (event_id, name, discipline, show_on_horsegpt) values ($1, 'Open Reining', 'reining', true) returning id`, [ev.id]);
  await sql(`insert into horsegpt.entries (event_id, class_id, entrant_id, horse_name, rider_name, status) values
    ($1, $2, $3, 'Sample Spin Doctor', 'Sample Rider A', 'entered'), ($1, $2, $3, 'Sample Slide Away', 'Sample Rider B', 'entered'),
    ($1, $2, $3, 'Sample Gold Chip', 'Sample Rider C', 'entered')`, [ev.id, cls.id, producer]);

  await signUpMember(page, "fantasy");
  await page.goto("/fan");
  await checkA11y(page, "fan-events");
  await page.getByRole("link", { name: new RegExp(evName) }).click();
  await expect(page.getByRole("heading", { level: 1, name: evName })).toBeVisible();
  await page.getByRole("button", { name: "Pick Sample Spin Doctor and Sample Rider A" }).click();
  await expect(page.getByRole("heading", { name: "My stable (1 of 5)" })).toBeVisible();
  await page.getByRole("button", { name: "Pick Sample Slide Away and Sample Rider B" }).click();
  await expect(page.getByRole("heading", { name: "My stable (2 of 5)" })).toBeVisible();
  await checkA11y(page, "fan-stable");

  await sql(`insert into horsegpt.results (event_id, class_id, horse_name, rider_name, place, score, status) values
    ($1, $2, 'Sample Spin Doctor', 'Sample Rider A', 1, 74.5, 'official'),
    ($1, $2, 'Sample Slide Away', 'Sample Rider B', 3, 72, 'official'),
    ($1, $2, 'Sample Gold Chip', 'Sample Rider C', 2, 73, 'official')`, [ev.id, cls.id]);
  await page.goto(`/fan?event=${ev.id}&tab=board`);
  const mine = page.getByRole("list", { name: "Leaderboard" }).getByRole("listitem").filter({ hasText: "(you)" });
  await expect(mine).toContainText("18 pts");
  await expect(mine).toContainText("1st");
  await checkA11y(page, "fan-board");
  await page.goto(`/fan?event=${ev.id}`);
  await expect(page.getByText("18 points")).toBeVisible();
});

test("meet: two adults switch it on and match; a member under 18 never sees it", async ({ page, browser }) => {
  await meetSwitch(true); // starts off, and goes back off after this file
  // Other runs may have left people switched on, so every card is found by this run's own words.
  const tag = randomUUID().slice(0, 6);
  const aboutA = `Barrel racer looking for people to haul with ${tag}.`;
  const aboutB = `Trail rider, new in town ${tag}.`;
  const card = (p: Page, about: string) => p.getByRole("article").filter({ hasText: about });
  await signUpMember(page, "meeta");
  await page.goto("/meet");
  await expect(page.getByRole("heading", { level: 1, name: "Meet horse people" })).toBeVisible();
  await checkA11y(page, "meet-off");
  await page.getByLabel("About you").fill(aboutA);
  await page.getByRole("button", { name: "Switch on Meet" }).click();
  await expect(page.getByRole("link", { name: "Matches", exact: true })).toBeVisible();

  const b = await another(browser, "meetb");
  await b.page.goto("/meet");
  await b.page.getByLabel("About you").fill(aboutB);
  await b.page.getByRole("button", { name: "Switch on Meet" }).click();
  await expect(card(b.page, aboutA)).toBeVisible();
  await expect(card(b.page, aboutA).locator("summary", { hasText: "Report" })).toBeVisible();
  await expect(card(b.page, aboutA).getByRole("button", { name: "Block" })).toBeVisible();
  await checkA11y(b.page, "meet-cards");
  await card(b.page, aboutA).getByRole("button", { name: /^Interested in / }).click();
  await expect(card(b.page, aboutA)).toHaveCount(0);
  await b.close();

  await page.goto("/meet");
  await expect(card(page, aboutB)).toBeVisible();
  // no way to message before both say Interested
  await expect(card(page, aboutB).getByRole("button", { name: /^Message / })).toHaveCount(0);
  await card(page, aboutB).getByRole("button", { name: /^Interested in / }).click();
  await expect(page).toHaveURL(/\/meet\?show=matches&new=1/);
  await expect(page.getByText("It’s a match")).toBeVisible();
  await checkA11y(page, "meet-matches");
  await card(page, aboutB).getByRole("button", { name: /^Message / }).click();
  await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}/);

  const kid = await another(browser, "meetminor");
  const kidId = await idOf(kid.email);
  if (!uuidOk(kidId)) throw new Error("bad id");
  // make this account under 18 (the age field is locked for members; triggers off for this one test update)
  await sql(`set session_replication_role = replica;
    update horsegpt.accounts set adult_on = current_date + 400 where user_id = '${kidId}';
    set session_replication_role = origin;`);
  await kid.page.goto("/meet");
  await expect(kid.page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(kid.page.getByText(aboutA)).toHaveCount(0);
  await kid.close();
});
