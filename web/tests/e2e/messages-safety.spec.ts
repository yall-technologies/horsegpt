import { test, expect, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, PASSWORD, sql } from "./helpers";
import { another, join, options, pair, say, type Member } from "./messages-helpers";

// Messages, what must never happen: one person's words going out under another's name on a shared phone, a chat with a page
// reaching someone who no longer runs it, or a report that staff can't read.
// With the page helper on, a send can slip past the browser's pretend "no signal" and go out at once, so it stays off here.
test.use({ serviceWorkers: "block" });
const WAITS = /It goes out by itself/;
const LONGER_THAN_A_TRY = 12_000;
const box = (page: Page) => page.getByLabel(/^Write a message/);
const written = async (chat: string, words: string) => (await sql<{ sender: string }>(
  `select horsegpt.user_of_link(sender_link) as sender from horsegpt_lockbox.dm_messages where thread_id = $1 and body = $2`, [chat, words])).map((r) => r.sender);

async function writeWithoutSignal(page: Page, words: string, draft: string) {
  await page.context().setOffline(true);
  await box(page).fill(words);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText(WAITS)).toBeVisible();
  await box(page).fill(draft);
}
async function signOut(page: Page) {
  await page.goto("/people");
  const [mine, menu] = [page.getByRole("button", { name: /Casey Rider/ }), page.getByRole("button", { name: "Open menu" })];
  await expect(menu.or(mine).filter({ visible: true }).first()).toBeVisible();
  if (await menu.isVisible()) await menu.click();
  await mine.filter({ visible: true }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).not.toHaveURL(/\/people/);
}
async function signIn(page: Page, email: string, chat: string) {
  await page.goto(`/sign-in?method=email&next=${encodeURIComponent(`/messages/${chat}`)}`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/messages/${chat}$`));
  await expect(box(page)).toBeVisible();
}
async function staff(browser: Browser): Promise<Member> {
  const s = await another(browser, "staff");
  await sql(`insert into horsegpt.admins (user_id) values ($1) on conflict do nothing`, [s.id]);
  return s;
}
async function report(page: Page) {
  await page.getByLabel("Bullying or harassment").check();
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Report sent.")).toBeVisible();
}

test("two people share a phone: what one wrote without a signal never shows to or goes out as the other", async ({ page, browser }) => {
  test.slow();
  const { a, b, chat } = await pair(page, browser);
  await writeWithoutSignal(a.page, "Written by the first one", "half a sentence");
  await a.page.goto("about:blank");
  await a.page.context().setOffline(false);
  await signOut(a.page);
  await signIn(a.page, b.email, chat);
  await expect(box(a.page)).toHaveValue("");
  await expect(a.page.getByText("Written by the first one")).toHaveCount(0);
  await a.page.goto("/messages");
  await expect(a.page.getByText(/waiting to send/)).toHaveCount(0);
  await a.page.waitForTimeout(LONGER_THAN_A_TRY);
  expect(await written(chat, "Written by the first one")).toEqual([]);
  await signOut(a.page);
  await signIn(a.page, a.email, chat);
  await expect(box(a.page)).toHaveValue("half a sentence");
  await expect.poll(() => written(chat, "Written by the first one"), { timeout: 20_000 }).toEqual([a.id]);
  await b.close();
});

test("a chat left open sends nothing after someone else signs in on the same phone", async ({ page, browser }) => {
  const { a, b, chat } = await pair(page, browser);
  await writeWithoutSignal(a.page, "Still in the old tab", "");
  await a.page.context().clearCookies();
  await a.page.context().addCookies(await b.page.context().cookies());
  await a.page.context().setOffline(false);
  await a.page.waitForTimeout(LONGER_THAN_A_TRY);
  expect(await written(chat, "Still in the old tab")).toEqual([]);
  await b.close();
});

test("a page that changes hands: the old chat closes, and one tap starts a chat with the new owner", async ({ page, browser }) => {
  const old = await join(page, "oldowner");
  const [now, asker] = [await another(browser, "newowner"), await another(browser, "asker")];
  const slug = `sample-meadow-${randomUUID().slice(0, 8)}`;
  await sql(`insert into horsegpt.profiles (owner_id, name, kind, slug, visibility, claim_status) values ($1, 'Sample Meadow', 'business', $2, 'public', 'claimed')`, [old.id, slug]);
  const start = async () => { await asker.page.getByRole("button", { name: "Message", exact: true }).click(); await expect(box(asker.page)).toBeVisible(); };
  await asker.page.goto(`/profiles/${slug}`);
  await start();
  await say(asker.page, "Do you have a stall?");
  const first = asker.page.url();
  await sql(`begin; set local session_replication_role = replica; update horsegpt.profiles set owner_id = '${now.id}' where slug = '${slug}'; commit`);
  await old.page.goto(new URL(first).pathname);
  await expect(old.page.getByText(/This chat is closed/)).toBeVisible();
  await expect(box(old.page)).toHaveCount(0);
  await asker.page.reload();
  await expect(asker.page.getByText(/This chat is closed/)).toBeVisible();
  await checkA11y(asker.page, "page-chat-closed");
  await start();
  await expect(asker.page).not.toHaveURL(first);
  await say(asker.page, "Do you still have a stall?");
  await now.page.goto("/messages?show=pages");
  await expect(now.page.getByRole("list", { name: "Conversations" }).getByText(/Do you still have a stall/)).toBeVisible();
  await now.close();
  await asker.close();
});

test("a barn message and a page's update can be reported, and staff read the words", async ({ page, browser }) => {
  test.slow();
  const owner = await join(page, "barnowner");
  const hand = await another(browser, "barnhand");
  const slug = `sample-hollow-${randomUUID().slice(0, 8)}`;
  const [barn] = await sql<{ id: string }>(`insert into horsegpt.profiles (owner_id, name, kind, slug, visibility, claim_status) values ($1, 'Sample Hollow', 'farm', $2, 'public', 'claimed') returning id`, [owner.id, slug]);
  await sql(`insert into horsegpt.barn_members (barn_id, user_id, role, invited_by, accepted_at) values ($1, $2, 'staff', $3, now())`, [barn.id, hand.id, owner.id]);
  await sql(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'profile', $2)`, [hand.id, barn.id]);
  await owner.page.goto(`/messages/${barn.id}`);
  await box(owner.page).fill("Rude words to the team");
  await owner.page.getByRole("button", { name: "Send", exact: true }).click();
  await hand.page.goto(`/messages/${barn.id}`);
  const menu = await options(hand.page, "Rude words to the team");
  await menu.getByText("Report", { exact: true }).click();
  await report(hand.page);

  await owner.page.goto(`/messages/pages/${barn.id}`);
  await owner.page.getByLabel("Your news").fill("Rude words to followers");
  await owner.page.getByRole("button", { name: "Send to followers" }).click();
  await expect(owner.page.getByRole("button", { name: "Take it back" })).toBeVisible();
  await hand.page.goto("/messages?show=updates");
  await hand.page.getByText("Report", { exact: true }).click();
  await report(hand.page);
  await checkA11y(hand.page, "updates-reported");

  const s = await staff(browser);
  await s.page.goto("/admin/reports");
  await expect(s.page.getByText("Rude words to the team")).toBeVisible();
  await expect(s.page.getByText(/Rude words to followers/)).toBeVisible();
  await s.close();
  await hand.close();
});
