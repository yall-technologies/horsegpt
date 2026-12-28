import { test, expect, type Page } from "@playwright/test";
import { SEED_PARENT, SEED_TEEN } from "../fixtures/seed-parent";
import { sql } from "./helpers";
import { another, befriend, card, good, post, signUp, tag } from "./social-seed";

// Coming back to a shared folder, a helper on a live's chat, and what a parent and a teen see, on the real database.
test.describe.configure({ timeout: 120_000 }); // several members sign up in each test

const TEEN = `(select id from auth.users where email = $1)`;
const phone = () => `+1555${Math.floor(1_000_000 + Math.random() * 8_999_999)}`;
async function signIn(page: Page, who: { email: string; password: string }, next: string) {
  await page.goto(`/sign-in?next=${encodeURIComponent(next)}&method=email`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(new RegExp(next));
}

test("somebody who left a shared folder is asked back, and it opens once they say yes", async ({ page, browser }) => {
  const me = await signUp(page, "askback"), mate = await another(browser, "asked");
  await befriend(me.id, mate.id);
  const name = `Sample folder ${tag()}`, about = `Trailers we liked ${tag()}`;
  const [f] = await sql<{ id: string }>(`insert into horsegpt.post_sets (owner_id, kind, name, about) values ($1, 'folder', $2, $3) returning id`, [me.id, name, about]);
  const url = `/feed/sets/${f?.id}`, share = async () => {
    await page.goto(url);
    await page.getByText("Share, change or delete it").click();
    await page.getByLabel("Share it with").selectOption(mate.id);
    await page.locator("form", { has: page.getByLabel("Share it with") }).getByRole("button", { name: "Share", exact: true }).click();
    await expect(page.getByRole("button", { name: /^Stop sharing/ })).toBeVisible();
  };
  await share();
  await mate.page.goto(url);
  await mate.page.getByRole("button", { name: "Leave this folder" }).click();
  await mate.page.getByRole("button", { name: "Tap again to leave" }).click();
  await expect(mate.page.getByRole("heading", { name: "That isn't here any more" })).toBeVisible();
  await share();
  await expect(page.getByText("Asked, no answer yet")).toBeVisible();
  await good(page, "a folder with an open question");
  await mate.page.goto("/feed/sets?show=folder");
  await expect(mate.page.getByText(/asks you back/)).toBeVisible();
  await mate.page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(mate.page.getByText(/^You left this folder\./)).toBeVisible();
  await expect(mate.page.getByText(about)).toHaveCount(0);
  await good(mate.page, "asked back to a folder");
  await mate.page.getByRole("button", { name: "Yes", exact: true }).click();
  await expect(mate.page.getByText(about)).toBeVisible();
  await mate.close();
});

test("a helper hides a comment on a live, and it is gone for everybody else", async ({ page, browser }) => {
  const host = await signUp(page, "helphost"), helper = await another(browser, "helper"), guest = await another(browser, "chatter");
  await befriend(host.id, helper.id);
  const words = `Arena talk ${tag()}`, rude = `Sample rude words ${tag()}`, id = await post(page, words);
  await sql(`insert into horsegpt.post_lives (post_id, kind, state, started_at, link) values ($1, 'video', 'live', now(), 'https://www.youtube.com/watch?v=aqz-KE-bpKQ')`, [id]);
  await sql(`insert into horsegpt.post_people (post_id, user_id, part, said) values ($1, $2, 'host', 'yes'), ($1, $3, 'moderator', 'yes')`, [id, host.id, helper.id]);
  await sql(`insert into horsegpt.post_comments (post_id, author, body) values ($1, $2, $3)`, [id, guest.id, rude]);
  for (const who of [helper, guest]) await who.page.route(/youtube/, (r) => r.fulfill({ contentType: "text/html", body: "<title>video</title>" }));
  await helper.page.goto(`/feed/${id}`);
  await expect(helper.page.getByText(rude)).toBeVisible();
  await good(helper.page, "a helper's view of the chat");
  await helper.page.getByRole("button", { name: "Hide from others" }).click();
  await expect(helper.page.getByText(rude)).toHaveCount(0);
  await guest.page.goto(`/feed/${id}`);
  await expect(guest.page.getByText("Only you and the poster see this comment.")).toBeVisible();
  await expect(guest.page.getByRole("button", { name: "Hide from others" })).toHaveCount(0);
  await helper.close(); await guest.close();
});

test("a teen's post takes no notes, and their parent sees what the feed adds and hears about a phone button", async ({ page, browser }) => {
  const other = await signUp(page, "teenreader"), words = `Barn day ${tag()}`, folder = `Colt photos ${tag()}`, call = phone();
  const [mine, theirs] = [await post(page, `Mine ${tag()}`), (await sql<{ id: string }>(`insert into horsegpt.posts (author, body, audience) values (${TEEN}, $2, 'everyone') returning id`, [SEED_TEEN.email, words]))[0]?.id];
  await page.goto(`/feed/${theirs}`);
  await expect(card(page, words)).toBeVisible();
  await expect(page.getByText(/^Something missing or wrong\?/)).toHaveCount(0);
  const fan = await another(browser, "notefan");
  await fan.page.goto(`/feed/${mine}`);
  await expect(fan.page.getByText(/^Something missing or wrong\?/)).toBeVisible();
  await fan.close();
  await sql(`insert into horsegpt.friend_asks (from_id, to_id) values ($2, ${TEEN})`, [SEED_TEEN.email, other.id]);
  await sql(`with s as (insert into horsegpt.post_sets (owner_id, kind, name) values ($2, 'folder', $3) returning id) insert into horsegpt.post_set_people (set_id, user_id) select s.id, ${TEEN} from s`, [SEED_TEEN.email, other.id, folder]);

  const teen = await (await browser.newContext()).newPage(), [t] = await sql<{ id: string; handle: string }>(`select a.user_id as id, a.public_handle as handle from horsegpt.accounts a where a.user_id = ${TEEN}`, [SEED_TEEN.email]);
  await signIn(teen, SEED_TEEN, `/members/${t?.handle}`);
  await teen.getByText("Links on my page and a code to scan").click();
  await expect(teen.getByText("Every member can see these, phone numbers too.")).toBeVisible();
  await teen.getByLabel("What link 1 is", { exact: true }).selectOption("call");
  await teen.getByLabel("Words on link 1", { exact: true }).fill("Call me");
  await teen.getByLabel("Address or phone number of link 1", { exact: true }).fill(call);
  await teen.getByRole("button", { name: "Save links" }).click();
  await expect(teen.getByText("Saved.")).toBeVisible();
  await good(teen, "my links");
  await teen.context().close();

  const mum = await (await browser.newContext()).newPage();
  await signIn(mum, SEED_PARENT, `/parent/${t?.id}`);
  await good(mum, "a teen's activity");
  const show = mum.getByRole("navigation", { name: "Show" });
  await show.getByRole("link", { name: "Shared folders" }).click();
  await expect(mum.locator("main li").filter({ hasText: folder })).toBeVisible();
  await show.getByRole("link", { name: "Friend requests" }).click();
  await expect(mum.locator("main li").filter({ hasText: "no answer yet" }).first()).toBeVisible();
  await mum.goto("/notifications");
  await expect(mum.getByText(/put phone numbers on a page/).first()).toBeVisible();
  await mum.context().close();
  // The sample teen is used by other tests too: put back as found.
  await sql(`delete from horsegpt.posts where id = $1`, [theirs]);
  await sql(`delete from horsegpt.friend_asks where to_id = $1`, [t?.id]);
  await sql(`delete from horsegpt.post_sets where owner_id = $1 and name = $2`, [other.id, folder]);
  await sql(`delete from horsegpt.social_links where owner_id = $1`, [t?.id]);
});
