import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// My Horses W12 click-through (spec Section 4): every My Horses screen on a made-up "TEST" horse, empty and filled,
// on phone and laptop, each with a screenshot kept in the test results and an accessibility check. The lent card
// (S22), the facts panel, admin screens and offline sends have their own click-throughs.
const shot = async (page: Page, name: string) => {
  await checkA11y(page, name);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
};

test("empty states: My Horses home, compare, claims", async ({ page }) => {
  await signUpMember(page, "screens0");
  await page.goto("/horses");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await shot(page, "s01-empty");
  await page.goto("/horses/compare");
  await expect(page.getByRole("heading", { name: "Pick two horses to compare." })).toBeVisible();
  await shot(page, "s20-empty");
  await page.goto("/claims");
  await shot(page, "s19-empty");
});

test("filled states: every horse screen", async ({ page, context }) => {
  const email = await signUpMember(page, "screens1");
  const [h] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, barn_name, breed, sex, color, foal_year, sire, dam, audience)
    select id, 'TEST Screens Mare', 'Sunny', 'Quarter Horse', 'mare', 'Sorrel', 2017, 'TEST Screens Sire', 'TEST Screens Dam', 'public'
    from auth.users where email = $1 returning id`, [email]);
  const base = `/horses/a-${h!.id}`;
  await page.goto("/horses");
  await expect(page.getByRole("link", { name: /TEST Screens Mare/ })).toBeVisible();
  await shot(page, "s01-filled");
  await context.setOffline(true);
  await expect(page.getByRole("status").filter({ hasText: "Waiting for signal" })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("s01-offline.png"), fullPage: true });
  await context.setOffline(false);

  const screens: [string, string, RegExp | string][] = [
    ["s04-overview", base, /TEST Screens Mare/], ["s05-pedigree", `${base}?tab=pedigree`, "Female family"],
    ["s06-results", `${base}?tab=results`, /results/i], ["s07-records", `${base}?tab=health`, /health/i],
    ["s08-files", `${base}?tab=files`, /files/i], ["s21-journal", `${base}?tab=journal`, /journal|notes/i],
    ["s23-photos", `${base}?tab=photos`, "No photos yet"], ["s09-people", `${base}/people`, /people/i],
    ["s10-shares", `${base}/people/shares`, /share/i], ["s11-sale", `${base}/people/sell`, /sale|sold/i],
    ["s12-share", `${base}/share`, /share/i], ["s13-edit", `${base}/edit`, /edit/i], ["s18-dna", `${base}/dna`, "HorseGPT DNA registry"],
    ["s15-public", `/horse/m/${h!.id}`, /TEST Screens Mare/], ["s16-find", "/horse/find?q=TEST%20Screens", /TEST Screens Mare/],
    ["s17-registry", "/horses/registry", /registr/i], ["s20-compare", `/horses/compare?h=${h!.id}&h=${h!.id}`, "Registered name"],
  ];
  for (const [name, url, sees] of screens) {
    await page.goto(url);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await expect(page.getByText(sees).filter({ visible: true }).first()).toBeVisible();
    await shot(page, name);
  }
});
