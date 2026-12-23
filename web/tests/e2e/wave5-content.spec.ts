import { test, expect, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, openFilterFold, pageAlert, signUpMember, sql } from "./helpers";

// Wave 5 content flows on the real database: find a vet or farrier and message them, the jobs board (post, answer by
// message), remote coaching on a ride video, the done-for-you entry service request, plus news and sponsors.
// Each test signs up its own members through the app; businesses and feeds it needs are made straight in the test
// database with made-up names.

type Seeded = { id: string; no: number; email: string; name: string };

// A member made in the database (never signs in). Adult unless a birth date is given.
async function seedMember(first: string): Promise<Seeded> {
  const email = `${first.toLowerCase()}-${randomUUID().slice(0, 8)}@example.test`;
  const [inv] = await sql<{ code: string }>(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  const id = randomUUID();
  const meta = { invite_code: inv.code, first_name: first, last_name: "Sample", residence_state: "UT", is_18_plus: true };
  await sql(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  const [a] = await sql<{ member_no: string }>(`select member_no from horsegpt.accounts where user_id = $1`, [id]);
  return { id, no: Number(a.member_no), email, name: `${first} S.` };
}
async function me(email: string) {
  const [r] = await sql<{ id: string; member_no: string; public_handle: string }>(`select u.id, a.member_no, a.public_handle from auth.users u join horsegpt.accounts a on a.user_id = u.id where u.email = $1`, [email]);
  return { id: r.id, no: Number(r.member_no), handle: r.public_handle };
}
async function secondMember(browser: Browser, tag: string): Promise<{ page: Page; email: string; close: () => Promise<void> }> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const email = await signUpMember(page, tag);
  return { page, email, close: () => ctx.close() };
}
// A few bytes that are enough for storage (the player shows its own "couldn't load" note for them).
const MP4 = Buffer.from("000000186674797069736f6d0000020069736f6d69736f32", "hex");

test("find a farrier in the directory, save them to my pros, and message them", async ({ page }) => {
  const owner = await seedMember("Hoofowner");
  const tag = randomUUID().slice(0, 6);
  const slug = `sample-hoof-care-${tag}`;
  const name = `Sample Hoof Care ${tag}`;
  const [biz] = await sql<{ id: string }>(
    `insert into horsegpt.profiles (owner_id, kind, slug, name, city, state, about, service_kind, lat, lng)
     values ($1, 'business', $2, $3, 'Ogden', 'UT', 'Trims and corrective shoeing.', 'farrier', 41.22, -111.97) returning id`,
    [owner.id, slug, name]);
  await signUpMember(page, "needfarrier");
  await page.goto("/directory");
  await checkA11y(page, "directory");
  await openFilterFold(page);
  await page.getByLabel("Kind").selectOption("farrier");
  await page.getByLabel("State").selectOption("UT");
  await page.getByLabel("Name or what you need").fill(tag);
  await page.getByRole("main").getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/kind=farrier/);
  const card = page.getByRole("article", { name });
  await expect(card).toBeVisible();
  await expect(card.getByText("Ogden, UT")).toBeVisible();
  await checkA11y(page, "directory-results");
  await card.getByRole("button", { name: `Save to my pros: ${name}` }).click();
  await expect(card.getByRole("button", { name: `Saved to my pros: ${name}` })).toBeVisible();
  const saved = await sql<{ kind: string }>(`select p.kind from horsegpt.providers p join auth.users u on u.id = p.created_by
    where p.source_profile_id = $1`, [biz.id]);
  expect(saved.map((r) => r.kind)).toEqual(["farrier"]);
  await card.getByRole("link", { name: `Message ${name}` }).click();
  await expect(page).toHaveURL(/\/messages\/new\?profile=/);
  await expect(page.getByText(`To: ${owner.name}`)).toBeVisible();
  await page.getByLabel(`Message to ${owner.name}`).fill("Hi, do you have room for two trims next week?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
  await expect(page.getByText("do you have room for two trims")).toBeVisible();
});

test("post a job; another member answers it by message and the poster sees it", async ({ page, browser }) => {
  const posterEmail = await signUpMember(page, "jobposter");
  const title = `Working student ${randomUUID().slice(0, 6)}`;
  await page.goto("/jobs/new");
  await checkA11y(page, "job-new");
  await page.getByLabel("Job title").fill(title);
  await page.getByLabel("Kind of job").selectOption("working_student");
  await page.getByLabel("State").selectOption("TX");
  await page.getByLabel("What the job is").fill("Email me at barn@example.test for details about riding and feeding.");
  await page.getByLabel(/only for people 18 or older/).check();
  await page.getByRole("button", { name: "Post the job" }).click();
  await expect(pageAlert(page)).toContainText("Take out phone numbers and emails");
  await page.getByLabel("What the job is").fill("Ride three horses a day, help with feeding and turnout. Lessons included.");
  await page.getByLabel(/only for people 18 or older/).check();
  await page.getByRole("button", { name: "Post the job" }).click();
  await expect(page).toHaveURL(/\/jobs\/[0-9a-f-]{36}\?posted=1$/);
  const jobId = new URL(page.url()).pathname.split("/").pop()!;
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(page.getByText("0 people have written to you")).toBeVisible();
  await checkA11y(page, "job-mine");

  const seeker = await secondMember(browser, "jobseeker");
  await seeker.page.goto("/jobs");
  await seeker.page.getByRole("link", { name: title }).click();
  await expect(seeker.page).toHaveURL(new RegExp(`/jobs/${jobId}$`));
  await expect(seeker.page.getByText(/phone|@example\.test/)).toHaveCount(0);
  await checkA11y(seeker.page, "job");
  await seeker.page.getByLabel(/^Message to/).fill("I'd love to apply. I've ridden reiners for five years.");
  await seeker.page.getByRole("button", { name: "Send message" }).click();
  await expect(seeker.page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
  await expect(seeker.page.getByText(`About your job post "${title}"`)).toBeVisible();
  await seeker.close();

  await page.goto(`/jobs/${jobId}`);
  await expect(page.getByText("1 person has written to you")).toBeVisible();
  const { id } = await me(posterEmail);
  const [n] = await sql<{ n: string }>(`select count(*) n from horsegpt.job_contacts c join horsegpt.job_posts j on j.id = c.job_id where j.poster_id = $1`, [id]);
  expect(Number(n.n)).toBe(1);
});

test("a rider shares a ride video; the coach comments at a time; the rider sees it on the video", async ({ page, browser }) => {
  await signUpMember(page, "rider");
  const coach = await secondMember(browser, "coach");
  const c = await me(coach.email);
  await page.goto("/coaching");
  await checkA11y(page, "coaching-empty");
  await page.getByLabel("Video of your ride").setInputFiles({ name: "ride.mp4", mimeType: "video/mp4", buffer: MP4 });
  await page.getByLabel("What was the ride?").fill("Pattern 4 practice");
  await page.getByLabel(/Your notes/).fill("Late lead change after the second barrel.");
  // The coach picker is type-to-search (names or @handle); member numbers are never asked for.
  await page.getByLabel("Your coach", { exact: true }).fill(`@${c.handle}`);
  await page.getByRole("list", { name: "Members found" }).getByRole("button").first().click();
  await expect(page.getByRole("status").filter({ hasText: "Change" })).toBeVisible();
  await page.getByLabel(/Note to your coach/).fill("Watch the second barrel please.");
  await page.getByRole("button", { name: "Share with my coach" }).click();
  await expect(page).toHaveURL(/\/coaching\/[0-9a-f-]{36}\?shared=1$/, { timeout: 20_000 });
  const logId = new URL(page.url()).pathname.split("/").pop()!;
  await expect(page.getByRole("heading", { level: 1, name: "Pattern 4 practice" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Get AI feedback" })).toHaveAttribute("href", /chat\?q=.*Late%20lead%20change/);

  await coach.page.goto("/coaching");
  await expect(coach.page.getByRole("heading", { name: "Shared with you to coach" })).toBeVisible();
  await coach.page.getByRole("link", { name: /Pattern 4 practice/ }).click();
  await expect(coach.page).toHaveURL(new RegExp(`/coaching/${logId}$`));
  await expect(coach.page.getByText("Watch the second barrel please.")).toBeVisible();
  await expect(coach.page.getByText("Late lead change")).toHaveCount(0); // the rider's own notes stay private
  await checkA11y(coach.page, "coaching-coach");
  await coach.page.getByLabel("At (min:sec)").fill("0:05");
  await coach.page.getByLabel("Comment", { exact: true }).fill("Sit back and lift your inside hand here.");
  await coach.page.getByRole("button", { name: "Add comment at 0:05" }).click();
  await expect(coach.page.getByText("Sit back and lift your inside hand here.")).toBeVisible();
  await coach.close();

  await page.goto(`/coaching/${logId}`);
  await expect(page.getByText("Sit back and lift your inside hand here.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Jump to 0:05" })).toBeVisible();
  await checkA11y(page, "coaching-rider");
  const [row] = await sql<{ at_ms: number }>(`select at_ms from horsegpt.video_comments where training_log_id = $1`, [logId]);
  expect(row.at_ms).toBe(5000);
});

test("request the done-for-you entry service: it becomes a support ticket and shows in my requests", async ({ page }) => {
  const email = await signUpMember(page, "entries");
  const event = `Sample Winter Series ${randomUUID().slice(0, 6)}`;
  await page.goto("/services");
  await checkA11y(page, "services");
  await page.getByRole("link", { name: /Done-for-you entries/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Done-for-you entries" })).toBeVisible();
  await checkA11y(page, "services-entries");
  await page.getByLabel("Event", { exact: true }).fill(event);
  await page.getByLabel("Horse or horses").fill("Sample horse two");
  await page.getByLabel("Classes or divisions").fill("Open 4D");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("status")).toContainText("Your entry service request was sent");
  await expect(page.getByText(/answers by/)).toBeVisible();
  const { id } = await me(email);
  const [t] = await sql<{ subject: string; status: string }>(`select subject, status from horsegpt.support_tickets where user_id = $1`, [id]);
  expect(t).toEqual({ subject: `Entry service: ${event}`, status: "open" });
  await page.goto("/services");
  await expect(page.getByRole("list", { name: "Your requests" }).getByText(`Entry service: ${event}`)).toBeVisible();
});

test("news: checked feeds show headlines that link out; following a topic fills the Following tab", async ({ page }) => {
  const tag = randomUUID().slice(0, 6);
  const [src] = await sql<{ id: string }>(
    `insert into horsegpt.news_sources (name, kind, feed_url, topics, status, last_fetched_at)
     values ($1, 'publication', $2, '{health}', 'ok', now()) returning id`, [`Sample Journal ${tag}`, `https://news-${tag}.example.test/feed`]);
  await sql(`insert into horsegpt.news_items (source_id, guid, title, link, published_at, summary) values ($1, 'g1', $2, $3, now(), 'Short summary.')`,
    [src.id, `Winter water tips ${tag}`, `https://news-${tag}.example.test/winter-water`]);
  await signUpMember(page, "reader");
  await page.goto("/news?topic=health");
  const link = page.getByRole("link", { name: new RegExp(`Winter water tips ${tag}`) });
  await expect(link).toHaveAttribute("href", `https://news-${tag}.example.test/winter-water`);
  await checkA11y(page, "news");
  await page.goto("/news?show=following");
  await expect(page.getByRole("heading", { name: "Pick what you want to follow" })).toBeVisible();
  await page.goto("/news/sources");
  await page.getByRole("button", { name: "Follow Horse health" }).click();
  await expect(page.getByRole("button", { name: "Following Horse health" })).toBeVisible();
  await checkA11y(page, "news-sources");
  await page.goto("/news?show=following");
  await expect(page.getByRole("link", { name: new RegExp(`Winter water tips ${tag}`) })).toBeVisible();
});

test("sponsors: an active sponsor shows as a labelled Sponsored card; a paused one doesn't", async ({ page }) => {
  const tag = randomUUID().slice(0, 6);
  await sql(`insert into horsegpt.sponsors (name, website, blurb) values ($1, 'https://feed.example.test', 'Hay delivered weekly.')`, [`Sample Feed ${tag}`]);
  await sql(`insert into horsegpt.sponsors (name, website, status) values ($1, 'https://paused.example.test', 'paused')`, [`Sample Paused ${tag}`]);
  await signUpMember(page, "sponsorview");
  await page.goto("/sponsors");
  const card = page.getByRole("complementary", { name: `Sponsored: Sample Feed ${tag}` });
  await expect(card).toBeVisible();
  await expect(card.getByText("Sponsored", { exact: true })).toBeVisible();
  await expect(page.getByText(`Sample Paused ${tag}`)).toHaveCount(0);
  await checkA11y(page, "sponsors");
});
