import { expect, test } from "@playwright/test";
import { checkA11y, sql } from "./helpers";
import { decide, fits, formWith, FRIEND, goAdmin, HELPER, ON_ADMIN_SITE, openAdminAs, openAs, RIDER, staffGoHome } from "./admin-people";

test.use(ON_ADMIN_SITE);
test.afterAll(staffGoHome);

const tag = () => Math.random().toString(36).slice(2, 8);

test("a member posts a suggestion, another votes, and staff answer that it is built", async ({ browser }) => {
  const idea = `Let me print the feed board ${tag()}`;
  const twin = `Feed board on paper ${tag()}`;
  try {
    const member = await openAs(browser, RIDER, "/suggestions");
    await member.getByLabel("What is it about?").selectOption({ index: 1 });
    await member.getByLabel("Your suggestion").fill(idea);
    await checkA11y(member, "suggestions");
    await fits(member);
    await member.getByRole("button", { name: "Post suggestion" }).click();
    const card = member.getByRole("listitem").filter({ hasText: idea });
    await expect(card).toContainText("Votes: 0");

    const friend = await openAs(browser, FRIEND, "/suggestions?show=new");
    const seen = friend.getByRole("listitem").filter({ hasText: idea });
    await seen.getByRole("button", { name: "Vote up" }).click();
    await expect(seen.getByRole("button", { name: "You voted up" })).toHaveAttribute("aria-pressed", "true");
    await expect(seen).toContainText("Votes: 1");
    await friend.getByLabel("What is it about?").selectOption({ index: 1 });
    await friend.getByLabel("Your suggestion").fill(twin);
    await friend.getByRole("button", { name: "Post suggestion" }).click();
    await expect(friend.getByRole("listitem").filter({ hasText: twin })).toBeVisible();

    const staff = await openAdminAs(browser, HELPER, "/admin/suggestions");
    const answerTo = (words: string) => staff.getByRole("listitem").filter({ hasText: words }).getByRole("link", { name: "Answer", exact: true });
    await answerTo(twin).click();
    const joined = formWith(staff, "Save answer");
    const same = joined.getByLabel(/^Same as another suggestion/);
    await same.selectOption(await same.locator("option", { hasText: idea }).getAttribute("value"));
    await decide(joined, "Save answer");
    await expect(staff.getByText(/^Saved\. /)).toBeVisible();

    await goAdmin(staff, "/admin/suggestions");
    await expect(staff.getByRole("listitem").filter({ hasText: twin })).toHaveCount(0);
    await answerTo(idea).click();
    const form = formWith(staff, "Save answer");
    await form.getByLabel("Status").selectOption("shipped");
    await form.getByLabel(/^Answer the member sees/).fill("It is under Print on the feed page.");
    await checkA11y(staff, "answering a suggestion");
    await fits(staff);
    await decide(form, "Save answer");
    await expect(staff.getByText(/people were told it is built/)).toBeVisible();

    await member.goto("/suggestions?show=shipped");
    await expect(card).toContainText("It is under Print on the feed page.");
    await expect(card).toContainText("Done");
  } finally {
    await sql("delete from horsegpt.area_suggestions where body = any($1)", [[idea, twin]]);
  }
});

test("staff write a help article, a visitor reads it, and it can be hidden again", async ({ browser }) => {
  const title = `Picking a hay net ${tag()}`;
  const visitor = await (await browser.newContext()).newPage();
  try {
    const staff = await openAdminAs(browser, HELPER, "/admin/help");
    await staff.getByRole("link", { name: "Add an article" }).click();
    const form = formWith(staff, "Save article");
    await form.getByLabel("Title").fill(title);
    await form.getByLabel("Words", { exact: true }).fill("Small holes slow a horse down.\n\n- Hang it **high**\n- Check it each day");
    await expect(form.getByRole("region", { name: "Preview" }).getByRole("listitem")).toHaveCount(2);
    await form.getByLabel("Show on the help page").check();
    await checkA11y(staff, "writing a help article");
    await fits(staff);
    await decide(form, "Save article");
    await expect(staff.getByText("Saved. It is on the help page.")).toBeVisible();

    await visitor.goto("/help");
    await visitor.getByRole("searchbox").first().fill(title);
    await expect(visitor.getByText("Small holes slow a horse down.").first()).toBeVisible();
    await checkA11y(visitor, "the public help page");
    await fits(visitor);

    await goAdmin(staff, "/admin/help");
    await staff.getByRole("link", { name: new RegExp(title) }).click();
    const edit = formWith(staff, "Save article");
    await edit.getByLabel("Show on the help page").uncheck();
    await decide(edit, "Save article");
    await expect(staff.getByText("Saved. It is hidden from the help page.")).toBeVisible();
    await visitor.goto("/help");
    await expect(visitor.getByText(title)).toHaveCount(0);
  } finally {
    await sql("delete from horsegpt.help_articles where title = $1", [title]);
  }
});
