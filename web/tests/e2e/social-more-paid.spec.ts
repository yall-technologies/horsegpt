import { test, expect, type Page } from "@playwright/test";
import { sql } from "./helpers";
import { another, card, good, post, signUp, tag, type Someone } from "./social-seed";

// Posts and groups for paying members, on the real database. The switch ships off; this turns it on and back off.
// Paying itself is Learn's monthly membership and has its own tests: here a paid membership is written straight in.
test.describe.configure({ mode: "serial", timeout: 180_000 });

const PRICE_CENTS = 900;
const flip = (on: boolean) => sql(`update horsegpt.feature_flags set enabled = $1 where key = 'social_memberships'`, [on]);
/** The running site keeps a switch for a few seconds. */
const until = (page: Page, url: string, seen: () => Promise<number>, want: number) => expect.poll(async () => { await page.goto(url); return seen(); }, { timeout: 70_000, intervals: [2000] }).toBe(want);
const sells = (who: Someone) => sql(`insert into horsegpt.learn_creator_plans (creator_id, monthly_cents, blurb) values ($1, $2, 'Weekly training notes')`, [who.id, PRICE_CENTS]);
const pays = (who: Someone, creator: Someone) => sql(`insert into horsegpt.learn_memberships (member_id, creator_id, monthly_cents, status, started_at, current_period_end) values ($1, $2, $3, 'active', now(), now() + interval '30 days')`, [who.id, creator.id, PRICE_CENTS]);
const stops = (who: Someone) => sql(`update horsegpt.learn_memberships set status = 'canceled', current_period_end = now() where member_id = $1`, [who.id]);

test.beforeAll(() => flip(true));
test.afterAll(() => flip(false));

test("a post for paying members opens for who pays and shows everybody else the way to join", async ({ page, browser }) => {
  const maker = await signUp(page, "paidmaker"); await sells(maker);
  const only = page.getByLabel(/For my paying members only/);
  await until(page, "/feed/new", () => only.count(), 1);
  const words = `Sample lesson plan ${tag()}`;
  const id = await post(page, words, async () => { await only.check(); await good(page, "compose for paying members"); });
  const fan = await another(browser, "payingfan"), other = await another(browser, "notpaying");
  await pays(fan, maker);
  await fan.page.goto(`/feed/${id}`);
  await expect(card(fan.page, words)).toBeVisible();
  await good(fan.page, "a post for paying members");
  await other.page.goto(`/feed/${id}`);
  await expect(other.page.getByText(words)).toHaveCount(0);
  await other.page.goto(`/members/${maker.handle}`);
  const box = other.page.getByRole("region", { name: /^Membership with/ });
  await expect(box.getByRole("button", { name: /^Join for \$9/ })).toBeVisible();
  await expect(box.getByText(/for members only/)).toBeVisible();
  await expect(other.page.getByText(words)).toHaveCount(0);
  await good(other.page, "the way to join");
  await stops(fan);
  await fan.page.goto(`/feed/${id}`);
  await expect(fan.page.getByText(words)).toHaveCount(0);
  await fan.close(); await other.close();
});

test("a group for paying members lets in who pays, and nobody else", async ({ page, browser }) => {
  const owner = await signUp(page, "paidowner"); await sells(owner);
  const name = `Sample Paid Club ${tag()}`;
  await page.goto("/groups/new");
  await page.getByLabel("Group name").fill(name);
  await page.getByLabel(/Anyone can join/).check();
  await page.getByRole("button", { name: "Start the group" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  const url = new URL(page.url()).pathname, box = page.locator("details", { has: page.getByLabel(/Topics to sort posts by/) }), only = box.getByLabel(/Only people who pay for my monthly membership/);
  await until(page, url, () => only.count(), 1);
  await box.locator("summary").click();
  await only.check();
  await box.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  const fan = await another(browser, "clubfan"), other = await another(browser, "clubother");
  await pays(fan, owner);
  await other.page.goto(url);
  await expect(other.page.getByRole("region", { name: /^Membership with/ }).getByRole("button", { name: /^Join for \$9/ })).toBeVisible();
  await expect(other.page.getByRole("button", { name: "Join group" })).toHaveCount(0);
  await good(other.page, "a group for paying members");
  await fan.page.goto(url);
  await fan.page.getByRole("button", { name: "Join group" }).click();
  await expect(fan.page.getByRole("button", { name: "Keep at the top" })).toBeVisible();
  await stops(fan);
  await fan.page.goto(url);
  await expect(fan.page.getByRole("button", { name: "Keep at the top" })).toHaveCount(0);
  await good(fan.page, "a group after the membership ended");
  await fan.close(); await other.close();
});

test("live from a phone is off, so a host sees no camera button", async ({ page }) => {
  await signUp(page, "phonehost");
  await page.goto("/feed/new?as=live");
  await expect(page.getByRole("radio", { name: /^Live video/ })).toBeVisible();
  await expect(page.getByLabel("Link to the video")).toHaveAttribute("required", "");
  await expect(page.getByRole("radio", { name: /^Audio room/ })).toHaveCount(0);
  await expect(page.getByText(/this phone/i)).toHaveCount(0);
});
