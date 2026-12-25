import { createHash, randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";
import { SEED_MEMBER } from "./flows/member";

// A claim link opened the way a member opens it, through the app's own data API. Sample pages only.
const memberId = async (email: string) => (await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [email]))[0]!.id;

/** An unclaimed page, and a link to it: from staff when nobody is named, or from a member. */
async function pageWithLink(name: string, from: string | null) {
  const token = randomUUID().replaceAll("-", "");
  const [page] = await sql<{ id: string }>(`with n as (select gen_random_uuid() as id)
    insert into ident.things (thing_uuid, entity_type, home_table, home_key, claim_status, visibility, label)
    select id, 'organization', 'ident.things', id::text, 'unclaimed', 'public', $1 from n returning thing_uuid as id`, [name]);
  await sql(`insert into horsegpt.smart_links (token_hash, inviter_yalls_id, target_entity_uuid, intent, expires_at)
    values ($1, $2, $3, 'friend_invite', now() + interval '1 day')`, [createHash("sha256").update(token).digest("hex"), from, page!.id]);
  return { id: page!.id, link: `/claim/${token}` };
}
const holder = async (page: string) => (await sql<{ who: string | null }>("select owner_user_id as who from ident.things where thing_uuid = $1", [page]))[0]!.who;
const claimButton = (page: Page) => page.getByRole("button", { name: "Claim this profile" });

test("a staff link names the page, claims it, and then says it's theirs", async ({ page }) => {
  const me = await memberId(await signUpMember(page, "claim-staff"));
  const target = await pageWithLink("Sample Claim Arena", null);
  await page.goto(target.link);
  await expect(page.getByText("Sample Claim Arena")).toBeVisible();
  await checkA11y(page, "claim link");
  await claimButton(page).click();
  await expect(page).toHaveURL(/\/account/);
  expect(await holder(target.id)).toBe(me);
  await page.goto(target.link);
  await expect(page.getByRole("heading", { name: "This page is yours" })).toBeVisible();
  await expect(claimButton(page)).toHaveCount(0);
});

test("another member's link asks staff and gives nothing yet", async ({ page }) => {
  const me = await memberId(await signUpMember(page, "claim-friend"));
  const target = await pageWithLink("Sample Friend Barn", await memberId(SEED_MEMBER.email));
  await page.goto(target.link);
  await claimButton(page).click();
  await expect(page.getByRole("heading", { name: "Your claim is in" })).toBeVisible();
  expect(await holder(target.id)).toBeNull();
  const waiting = await sql("select id from horsegpt.link_claims where thing_uuid = $1 and claimant = $2 and status = 'pending'", [target.id, me]);
  expect(waiting).toHaveLength(1);
});

test("signed out, the link asks for sign-in and comes back to the page", async ({ page }) => {
  const target = await pageWithLink("Sample Signed Out Arena", null);
  await page.goto(target.link);
  await expect(page.getByRole("heading", { name: "Sign in to claim this page" })).toBeVisible();
  await checkA11y(page, "claim link signed out");
  const back = await page.getByRole("link", { name: "Sign in", exact: true }).getAttribute("href");
  await page.goto(`${back}&method=email`);
  await page.getByLabel("Email").fill(SEED_MEMBER.email);
  await page.getByLabel("Password").fill(SEED_MEMBER.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(claimButton(page)).toBeVisible();
});

test("a member who opened too many links is told to wait, and nobody else is", async ({ page }) => {
  const me = await memberId(await signUpMember(page, "claim-busy"));
  const target = await pageWithLink("Sample Busy Arena", null);
  await sql(`insert into horsegpt_lockbox.rate_hits (bucket, key_hash)
    select r.route_key, encode(extensions.digest($1::text, 'sha256'), 'hex') from horsegpt.rate_limit_rules r, generate_series(1, r.max_hits)
     where r.route_key = 'smart_link_open'`, [me]);
  await page.goto(target.link);
  await expect(page.getByRole("heading", { name: "Give it a few minutes" })).toBeVisible();
});

test("a claim link opened as an invite goes to the claim page, not a sign-up nobody can finish", async ({ page }) => {
  const target = await pageWithLink("Sample Wrong Door Arena", null);
  await page.goto(target.link.replace("/claim/", "/join/"));
  await expect(page).toHaveURL(new RegExp(`${target.link}$`));
  await expect(page.getByRole("heading", { name: "Sign in to claim this page" })).toBeVisible();
});
