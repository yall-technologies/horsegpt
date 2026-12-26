import { expect, test } from "@playwright/test";
import { sql } from "./helpers";
import { looksRight, newMember, newPro, type Pro } from "./directory-seed";

// What members tell each other and what staff look after: recommendations, votes, fixes, reports, word lists.
test.describe.configure({ mode: "serial" });
let pro: Pro, a: Awaited<ReturnType<typeof newMember>>, b: Awaited<ReturnType<typeof newMember>>;
test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000);
  pro = await newPro(browser, "known"); a = await newMember(browser, "asker"); b = await newMember(browser, "helper");
});

test("my pros: add one by hand, change it, take it off", async () => {
  const p = a.page;
  await p.goto("/directory/saved");
  await p.getByLabel("Name", { exact: true }).fill("Sample Vet");
  await p.getByLabel("After hours phone", { exact: false }).fill("555-010-0144");
  await p.getByRole("button", { name: "Add to my pros" }).click();
  const mine = p.getByRole("list", { name: "My pros" });
  await expect(mine.getByText("Sample Vet")).toBeVisible();
  await expect(mine.getByRole("link", { name: "After hours" })).toHaveAttribute("href", /^tel:/);
  // The add form folds away with its button mid-fade, and a fade inside a closed fold never ends: look at the page fresh.
  await p.reload();
  await looksRight(p, "my-pros");
  await mine.getByText("Change or remove").click();
  await mine.getByRole("button", { name: "Remove from my list" }).click();
  await mine.getByRole("button", { name: "Tap again to remove" }).click();
  await expect(p.getByText("Nobody saved yet.", { exact: false })).toBeVisible();
});

test("one member asks who to use, another recommends a business and votes for it", async () => {
  test.setTimeout(60_000);
  const what = `A farrier for sore feet ${a.userId.slice(0, 4)}`;
  await a.page.goto("/directory/ask-around");
  if (!(await a.page.getByLabel("Who are you looking for?").isVisible())) await a.page.getByText("Ask a question", { exact: true }).click();
  await a.page.getByLabel("Who are you looking for?").fill(what);
  await a.page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(a.page.getByRole("heading", { name: what })).toBeVisible();
  const url = a.page.url(), p = b.page;
  await p.goto("/directory/ask-around");
  await looksRight(p, "ask-around");
  await p.getByRole("link", { name: what }).click();
  await p.getByLabel("Find the business").fill(pro.name);
  await p.getByRole("button", { name: "Find", exact: true }).click();
  await p.getByRole("list", { name: "Businesses found" }).getByLabel("Why", { exact: false }).first().fill("Fixed my mare.");
  await p.getByRole("button", { name: `Recommend ${pro.name}` }).click();
  await expect(p.getByText("1 member", { exact: true })).toBeVisible();
  await looksRight(p, "ask-around-one");
  await a.page.goto(url);
  await expect(a.page.getByText("Fixed my mare.")).toBeVisible();
  await p.getByRole("link", { name: pro.name }).first().click();
  await p.getByRole("button", { name: "Vote Barn Fave" }).click();
  await expect(p.getByRole("button", { name: "Take my vote back" })).toBeVisible();
  await sql(`update horsegpt.system_settings set value = '1' where key = 'fave_min_votes'`);
  await p.goto("/directory/faves?state=UT");
  await expect(p.getByRole("heading", { name: "Barn Faves" })).toBeVisible();
  await looksRight(p, "faves");
});

test("a fix goes to the business, and one tap puts it on the page", async () => {
  const p = b.page;
  await p.goto(`/profiles/${pro.slug}`);
  await p.getByText("Something wrong here? Suggest a fix").click();
  await p.getByLabel("What needs fixing").selectOption("phone");
  await p.getByLabel("What it should say").fill("555-010-0177");
  await p.getByRole("button", { name: "Send the fix" }).click();
  await expect(p.getByText("Thank you", { exact: false })).toBeVisible();
  await pro.page.goto(`/directory/pro/${pro.pageId}/page`);
  await pro.page.getByRole("button", { name: "Use it" }).click();
  await expect(pro.page.getByText("555-010-0177")).toBeHidden();
  await p.reload();
  await expect(p.getByText("555-010-0177").first()).toBeVisible();
});

test("a reported review reaches staff, who hide it with a reason", async () => {
  test.setTimeout(60_000);
  const body = `Rude words ${b.userId.slice(0, 6)}`;
  await sql(`insert into horsegpt.biz_reviews (profile_id, reviewer_id, stars, recommends, body) values ($1, $2, 1, false, $3)`, [pro.pageId, b.userId, body]);
  const p = a.page;
  await p.goto(`/profiles/${pro.slug}`);
  await expect(p.getByText(body)).toBeVisible();
  await p.getByText("Report this review").click();
  await p.getByRole("button", { name: "Send report" }).click();
  await expect(p.getByText("Staff look at it.", { exact: false })).toBeVisible();
  await p.goto("/admin/directory/waiting");
  await expect(p.getByRole("heading", { name: "Waiting for staff" })).toBeHidden();
  await sql(`insert into horsegpt.admins (user_id, note) values ($1, 'e2e') on conflict do nothing`, [pro.userId]);
  try {
    const s = pro.page;
    await s.goto("/admin/directory/waiting");
    await looksRight(s, "staff");
    const row = s.getByRole("listitem").filter({ hasText: body });
    await row.getByLabel(/^Why: hide the review/).fill("Rude");
    await row.getByRole("button", { name: "Hide the review" }).click();
    await expect(s.getByText(body)).toBeHidden();
  } finally { await sql(`delete from horsegpt.admins where user_id = $1`, [pro.userId]); }
  await p.goto(`/profiles/${pro.slug}`);
  await expect(p.getByText(body)).toBeHidden();
});
