import { expect, test } from "@playwright/test";
import { checkA11y, sql } from "./helpers";
import { decide, fits, formWith, FRIEND, goAdmin, HELPER, idOf, ON_ADMIN_SITE, openAdminAs, openAs, OWNER, RIDER, staffGoHome } from "./admin-people";

test.use(ON_ADMIN_SITE);
test.afterAll(staffGoHome);

const tag = () => Math.random().toString(36).slice(2, 8);

test("a member asks for a second look at a hidden post, another staff person puts it back, and it moves to Settled", async ({ browser }) => {
  const words = `My good horse at the gate ${tag()}`;
  const [rider, friend, helper] = [await idOf(RIDER), await idOf(FRIEND), await idOf(HELPER)];
  const [post] = await sql<{ id: string }>("insert into horsegpt.posts (author, body) values ($1, $2) returning id", [rider.id, words]);
  await sql(`insert into horsegpt.reports (reporter, target_kind, target_id, target_owner, reason) values ($1, 'post', $2, $3, 'spam')`, [friend.id, post.id, rider.id]);
  try {
    const staff = await openAdminAs(browser, HELPER, "/admin/reports");
    const report = staff.getByRole("listitem").filter({ hasText: words }).first();
    await decide(report, "Hide it from members", "Tap again to hide it", "Looks like spam");
    await expect.poll(async () => (await sql<{ by: string | null }>("select resolved_by as by from horsegpt.reports where target_id = $1", [post.id]))[0].by).toBe(helper.id);

    const member = await openAs(browser, RIDER, "/safety");
    const hid = member.getByRole("region", { name: "Things we hid" });
    await expect(hid).not.toContainText("Looks like spam");
    await hid.getByText("Ask us to look again", { exact: true }).first().click();
    const why = `It is only a picture of my horse ${tag()}`;
    await hid.getByLabel(/Why should it come back/).first().fill(why);
    await hid.getByRole("button", { name: "Send appeal" }).first().click();
    const mine = hid.getByRole("listitem").filter({ hasText: why });
    await expect(mine).toContainText("You asked for a second look");
    await checkA11y(member, "things we hid");
    await fits(member);

    const owner = await openAdminAs(browser, OWNER, "/admin/second-looks");
    const card = owner.getByRole("listitem").filter({ hasText: why });
    await expect(card.getByRole("link", { name: "Open the post" })).toHaveAttribute("href", `/feed/${post.id}`);
    await checkA11y(owner, "second looks");
    await fits(owner);
    await decide(card, "Put it back", undefined, "You are right, sorry about that");
    await expect.poll(async () => (await sql<{ at: string | null }>("select hidden_at as at from horsegpt.posts where id = $1", [post.id]))[0].at).toBeNull();
    await goAdmin(owner, "/admin/second-looks");
    await expect(card).toHaveCount(0);
    await owner.getByRole("link", { name: "Settled", exact: true }).click();
    await expect(card).toContainText("Put back");
    await expect(card).toContainText("You are right, sorry about that");
    await checkA11y(owner, "settled second looks");
    await fits(owner);
    await member.reload();
    await expect(mine).toContainText("Back up. Members can see it again");
  } finally { await sql("delete from horsegpt.posts where id = $1", [post.id]); }
});

test("a member hidden as a whole sees it on the safety page and can ask for a second look", async ({ browser }) => {
  const [rider, friend] = [await idOf(RIDER), await idOf(FRIEND)];
  const [report] = await sql<{ id: string }>(`insert into horsegpt.reports (reporter, target_kind, target_id, target_owner, reason, status, resolved_at)
    values ($1, 'member', $2, $2, 'harassment', 'hidden', now()) returning id`, [friend.id, rider.id]);
  const [hidden] = await sql<{ id: string }>("insert into horsegpt.hidden_items (report_id, target_kind, target_id, owner, hidden_at) values ($1, 'member', $2, $2, now()) returning id", [report.id, rider.id]);
  try {
    const page = await openAs(browser, RIDER, "/safety");
    const whole = page.getByRole("region", { name: "Things we hid" }).getByRole("listitem").filter({ hasText: "Your pages, horses and posts" });
    await expect(whole).toContainText("Hidden from other members");
    await expect(whole.getByText("Ask us to look again", { exact: true })).toBeVisible();
    await checkA11y(page, "a member hidden as a whole");
    await fits(page);
  } finally {
    await sql("delete from horsegpt.hidden_items where id = $1", [hidden.id]);
    await sql("delete from horsegpt.reports where id = $1", [report.id]);
  }
});

test("a listed word stops a post while the word list is on", async ({ browser }) => {
  const word = `zorkle${tag()}`;
  const rider = await idOf(RIDER);
  const page = await openAdminAs(browser, HELPER, "/admin/words");
  const say = () => sql("insert into horsegpt.posts (author, body) values ($1, $2) returning id", [rider.id, `Selling a ${word} today`]);
  try {
    await expect(page.getByText(/^The word list is off\./)).toBeVisible();
    const add = formWith(page, "Stop the post");
    await add.getByLabel("Word or short phrase").fill(word);
    await checkA11y(page, "the word list");
    await fits(page);
    await decide(add, "Stop the post");
    const row = page.getByRole("listitem").filter({ hasText: word });
    await expect(row).toContainText("Stops the post");
    await page.getByRole("link", { name: "Open the switch" }).click();
    await expect(page.getByRole("status").first()).toContainText(/found/);
    await expect(page.getByRole("combobox").first()).toBeVisible();
    await sql("update horsegpt.feature_flags set enabled = true where key = 'word_list'");
    await expect(say()).rejects.toThrow(/HG_WORDS/);
    await page.goBack();
    await row.getByText("Remove this one").click();
    await decide(row, "Remove");
    await expect(row).toHaveCount(0);
    await say();
  } finally {
    await sql("update horsegpt.feature_flags set enabled = false where key = 'word_list'");
    await sql("delete from horsegpt.word_list where words = $1", [word]);
    await sql("delete from horsegpt.posts where body like $1", [`%${word}%`]);
  }
});

test("a legal letter shows late, is taken up, finished, and opened again", async ({ browser }) => {
  const email = `letter.${tag()}@example.test`;
  await sql(`insert into horsegpt.legal_requests (kind, email, payload, created_at)
    values ('copyright', $1, '{"name":"Sample Sender","work":"A photo of a grey mare","page":"/horses"}', now() - interval '3 days')`, [email]);
  try {
    const page = await openAdminAs(browser, HELPER, "/admin/legal");
    const letter = page.getByRole("listitem").filter({ hasText: email });
    await expect(letter).toContainText("Late, nobody has looked at it yet");
    await expect(letter).toContainText("A photo of a grey mare");
    await checkA11y(page, "legal letters");
    await fits(page);
    await decide(letter, "In review");
    await expect(letter.locator("span", { hasText: /^In review$/ })).toBeVisible();
    await decide(letter, "Done", undefined, "Took the photo down");
    await expect(letter).toHaveCount(0);
    await page.getByRole("link", { name: "Finished", exact: true }).click();
    await expect(letter).toContainText("Took the photo down");
    await decide(letter, "Open it again");
    await expect(letter).toHaveCount(0);
  } finally { await sql("delete from horsegpt.legal_requests where email = $1", [email]); }
});
