import { test, expect, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, signUpMember, sql } from "./helpers";

type Seeded = { id: string; no: number; handle: string; email: string; name: string };

// A member made in the database (never signs in). Adult unless a birth date is given.
async function seedMember(first: string, birthDate?: string): Promise<Seeded> {
  const email = `${first.toLowerCase()}-${randomUUID().slice(0, 8)}@example.test`;
  const [inv] = await sql<{ code: string }>(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  const id = randomUUID();
  const meta = { invite_code: inv.code, first_name: first, last_name: "Sample", residence_state: "TX", ...(birthDate ? { is_18_plus: false, birth_date: birthDate } : { is_18_plus: true }) };
  await sql(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  const [a] = await sql<{ member_no: string; public_handle: string }>(`select member_no, public_handle from horsegpt.accounts where user_id = $1`, [id]);
  return { id, no: Number(a.member_no), handle: a.public_handle, email, name: `${first} S.` };
}
async function me(email: string) {
  // Member pages live at /members/<public handle>; the old numeric address is a 404 for other members.
  const [r] = await sql<{ id: string; member_no: string; public_handle: string }>(`select u.id, a.member_no, a.public_handle from auth.users u join horsegpt.accounts a on a.user_id = u.id where u.email = $1`, [email]);
  return { id: r.id, no: Number(r.member_no), handle: r.public_handle };
}
async function seedPost(author: string, body: string, audience = "everyone"): Promise<string> {
  // The phone and laptop runs share one database and the same wording; clear the earlier run's copy so the
  // feed shows exactly one post with this text.
  await sql(`delete from horsegpt.posts where body = $1`, [body]);
  const [p] = await sql<{ id: string }>(`insert into horsegpt.posts (author, body, audience) values ($1, $2, $3) returning id`, [author, body, audience]);
  return p.id;
}
async function secondMember(browser: Browser, tag: string): Promise<{ page: Page; email: string; close: () => Promise<void> }> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const email = await signUpMember(page, tag);
  return { page, email, close: () => ctx.close() };
}

test("staff hide a post, its owner asks for a second look, and staff put it back", async ({ page, browser }) => {
  const words = `Hay for sale ${randomUUID().slice(0, 8)}`;
  const owner = await me(await signUpMember(page, "hidden-owner"));
  const post = await seedPost(owner.id, words);
  const reporter = await seedMember("Reporter");
  await sql(`insert into horsegpt.reports (reporter, target_kind, target_id, target_owner, reason, created_at) values ($1, 'post', $2, $3, 'spam', now() - interval '2 days')`, [reporter.id, post, owner.id]);

  const admin = await secondMember(browser, "second-look-admin");
  await sql(`insert into horsegpt.admins (user_id) select id from auth.users where email = $1 on conflict do nothing`, [admin.email]);
  try {
    await admin.page.goto("/admin/reports");
    const report = admin.page.getByRole("listitem").filter({ hasText: words });
    await expect(report.getByText("Late, was due")).toBeVisible();
    await report.getByLabel("Your reason (saved in the log)").fill("Looks like spam to me");
    await report.getByRole("button", { name: "Hide it from members" }).click();
    await report.getByRole("button", { name: "Tap again to hide it" }).click();
    await expect(admin.page.getByText("Hidden from members.")).toBeVisible();

    await page.goto("/notifications");
    await expect(page.getByText("We hid your post").first()).toBeVisible();
    await page.goto("/safety");
    await expect(page.getByRole("heading", { name: "Things we hid" })).toBeVisible();
    await expect(page.getByText("Looks like spam to me")).toHaveCount(0);
    await checkA11y(page, "safety-hidden");
    await page.screenshot({ path: `/tmp/shot133-member-${test.info().project.name}.png`, fullPage: true });
    await page.getByText("Ask us to look again", { exact: true }).click();
    await page.getByLabel(/Why should it come back/).fill(`${words} is from my own field`);
    await page.getByRole("button", { name: "Send appeal" }).click();
    await expect(page.getByText(/You asked for a second look/)).toBeVisible();

    await admin.page.goto("/admin/reports");
    const look = admin.page.getByRole("region", { name: "Second looks" }).getByRole("listitem").filter({ hasText: `${words} is from my own field` });
    await expect(look.getByText("Answer by")).toBeVisible();
    await checkA11y(admin.page, "admin-second-looks");
    await admin.page.screenshot({ path: `/tmp/shot133-admin-${test.info().project.name}.png`, fullPage: true });
    await look.getByLabel("Your reason (saved in the log)").fill("It is their own hay");
    await look.getByRole("button", { name: "Put it back" }).click();
    await expect.poll(async () => (await sql<{ up: boolean }>(`select hidden_at is null as up from horsegpt.posts where id = $1`, [post]))[0].up).toBe(true);
    await page.goto("/safety");
    await expect(page.getByText(/Back up. Members can see it again/)).toBeVisible();
  } finally {
    await sql(`delete from horsegpt.admins where user_id in (select id from auth.users where email = $1)`, [admin.email]);
    await admin.close();
  }
});
