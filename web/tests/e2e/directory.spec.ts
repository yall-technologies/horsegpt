import { expect, test } from "@playwright/test";
import { checkA11y, openFilterFold, signUpMember, sql } from "./helpers";

// Business directory: listings show everything the list has (Kinnon 2026-12-16), claim by confirmed phone, riders link and wait for a yes.
// The directory itself comes from the test stand-in (scripts/mock-services.mjs), like the horse registry.

// Unclaimed directory pages are held by the first admin. Make sure the test database has one.
test.beforeAll(async () => {
  await sql(`insert into horsegpt.admins (user_id, note)
             select user_id, 'e2e directory holder' from horsegpt.accounts where not exists (select 1 from horsegpt.admins)
             order by created_at limit 1`);
  // The claim test below hands the business to a member; the other project's run starts from "not claimed yet" again.
  await sql(`delete from horsegpt.page_claims where page_id in (select id from horsegpt.profiles where directory_ref is not null)`);
  await sql(`select set_config('horsegpt.allow_page_admin', 'on', false);
             update horsegpt.profiles set claim_status = 'unclaimed', owner_id = (select user_id from horsegpt.admins order by created_at limit 1)
              where directory_ref is not null and claim_status <> 'unclaimed'`);
});

test("directory search, business page shows contact details, phone needed to claim, rider link waits", async ({ page }) => {
  await signUpMember(page, "directory");
  await sql(`insert into horsegpt.admins (user_id, note)
             select user_id, 'e2e directory holder' from horsegpt.accounts where not exists (select 1 from horsegpt.admins)
             order by created_at limit 1`);
  await page.goto("/businesses");
  await expect(page.getByRole("heading", { name: "Business directory" })).toBeVisible();
  await openFilterFold(page);
  await expect(page.getByLabel("Service", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Sort by", { exact: true })).toBeVisible();
  await checkA11y(page, "directory");
  await page.getByLabel("Business name or town").fill("double");
  await page.getByRole("main").getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("link", { name: /Double M Stables/ }).click();
  await expect(page.getByRole("heading", { name: "Double M Stables" })).toBeVisible();
  await expect(page.getByText("Dallas, Texas").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "dmstables.example", exact: true })).toBeVisible();
  await expect(page.getByText("Not claimed yet")).toBeVisible();
  await checkA11y(page, "directory-business");
  // rating, directions, services and people
  await expect(page.getByText("4.7 ★ (52 Google reviews)")).toBeVisible();
  await expect(page.getByText("Google rating as of Jun 30, 2026")).toBeVisible();
  await expect(page.getByRole("link", { name: "Directions" })).toHaveAttribute("href", /google\.com\/maps\/dir\/\?api=1&destination=/);
  await expect(page.getByRole("heading", { name: "Services" })).toBeVisible();
  await expect(page.getByText("Lessons", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "People" })).toBeVisible();
  await expect(page.getByText("Jane Roe")).toBeVisible();
  await expect(page.getByRole("region", { name: "People" }).getByText("Owner")).toBeVisible();
  // phone, email and address show (Kinnon 2026-12-16 03:01 UTC: show it all)
  await expect(page.getByRole("link", { name: "(555) 123-4567" })).toHaveAttribute("href", "tel:+15551234567");
  await expect(page.getByRole("link", { name: "info@dmstables.example" })).toHaveAttribute("href", "mailto:info@dmstables.example");
  await expect(page.getByText("12 Main St, Dallas, TX 75001")).toBeVisible();
  await expect(page.getByRole("link", { name: /Facebook: facebook.com\/dmstables/ })).toBeVisible();

  // claim without a confirmed phone: told to confirm one first, nothing claimed
  await page.getByRole("button", { name: "Claim this business" }).click();
  await expect(page.getByText("Add and confirm your cell phone first")).toBeVisible();

  // link yourself: waits for the business
  await page.getByLabel("Link yourself").selectOption("rides_for");
  await page.getByRole("button", { name: "Link me" }).click();
  await expect(page.getByText("It shows on the business page once the business says yes.")).toBeVisible();
  await expect(page.getByText("I ride for them · waiting for the business")).toBeVisible();
  const [p] = await sql<{ claim_status: string; directory_ref: string }>(
    `select claim_status, directory_ref from horsegpt.profiles where directory_ref = 'mock-1'`);
  expect(p.claim_status).toBe("unclaimed");
});

test("a confirmed phone that matches the listed number claims the business at once", async ({ page }) => {
  const email = await signUpMember(page, "claimer");
  // A phone number belongs to one account; an earlier run (the other project) may still hold it.
  await sql(`update auth.users set phone = null, phone_confirmed_at = null where phone = '15551234567'`);
  await sql(`update auth.users set phone = '15551234567', phone_confirmed_at = now() where email = $1`, [email]);
  await page.goto("/businesses/double-m-stables-abc123");
  // beforeAll hands every listing back to "not claimed yet", so this always starts unclaimed.
  await page.getByRole("button", { name: "Claim this business" }).click();
  await expect(page.getByText("the page is yours now")).toBeVisible();
  await expect(page.getByText("Claimed by the business")).toBeVisible();
});

test("a made-up claim link is refused", async ({ page }) => {
  await signUpMember(page, "badlink");
  await page.goto(`/businesses/claim/${"0".repeat(36)}`);
  await expect(page.getByRole("heading", { name: "This claim link is used up or expired" })).toBeVisible();
});
