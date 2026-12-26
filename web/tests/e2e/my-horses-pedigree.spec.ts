import { test, expect, type Page } from "@playwright/test";
import { checkA11y, pageAlert, signUpMember, sql } from "./helpers";

// Pedigree: pick a real sire, his ancestors come along, inbreeding, family, and horses side by side.
test.setTimeout(150_000);
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
const open = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });

test("pick the sire and dam, see who is on both sides, then compare", async ({ page }) => {
  const wide = test.info().project.name === "laptop";
  const email = await signUpMember(page, "pedigree");
  const [{ id: me }] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  const tag = Date.now().toString().slice(-6);
  const add = async (name: string, sex: string, year: number, sire: string | null, dam: string | null) =>
    (await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, sex, foal_year, sire, dam) values ($1, $2, $3, $4, $5, $6) returning id`, [me, `${name} ${tag}`, sex, year, sire, dam]))[0]!.id;
  const foal = await add("Sample Willow Foal", "mare", 2020, null, null);
  const sire = await add("Sample Willow Sire", "stallion", 2010, "Sample Shared Grandsire", "Sample Sire Dam");
  const dam = await add("Sample Willow Dam", "mare", 2011, "Sample Shared Grandsire", "Sample Dam Dam");
  await sql(`with e as (insert into horsegpt.events (owner_id, name, slug, kind, starts_on, status) values ($1, 'Sample Spring Show', 'sample-ped-${tag}', 'jackpot', '2025-04-01', 'draft') returning id),
    c as (insert into horsegpt.classes (event_id, name) select id, 'Open' from e returning id, event_id)
    insert into horsegpt.results (event_id, class_id, animal_id, horse_name, rider_name, place, money_cents) select event_id, id, $2, 'Sample Willow Sire', 'Sample Rider', 1, 50000 from c`, [me, sire]);

  await open(page, `/horses/a-${foal}?tab=info`);
  await page.getByRole("link", { name: "Full pedigree, inbreeding and family" }).click();
  await expect(page.getByText("No ancestors on file yet.")).toBeVisible();
  await page.waitForLoadState("networkidle");
  const form = page.getByTestId("parent-form");
  const pick = async (path: string, find: string) => {
    await form.getByLabel("Which ancestor?").selectOption(path);
    await form.getByLabel("Registered name").fill(find);
    await form.getByRole("button", { name: "Find this horse" }).click();
    await form.getByRole("button", { name: new RegExp(`${find}.*in HorseGPT`) }).click();
  };
  await pick("S", `Sample Willow Dam ${tag}`);
  await expect(pageAlert(page)).toContainText("can't be the sire");
  await pick("S", `Sample Willow Sire ${tag}`);
  await expect(form.getByText(`Sample Willow Sire ${tag} saved.`)).toBeVisible({ timeout: 20_000 });
  await pick("D", `Sample Willow Dam ${tag}`);
  await expect(form.getByText(`Sample Willow Dam ${tag} saved.`)).toBeVisible({ timeout: 20_000 });

  // Half brother to half sister: the grandsire came along with each parent.
  await expect(page.getByTestId("inbreeding")).toContainText("12.50%");
  await expect(page.getByTestId("inbreeding")).toContainText(/Sample Shared Grandsire/i);
  const tree = page.getByTestId(wide ? "tree-wide" : "tree-phone");
  await expect(tree.getByText("both sides").first()).toBeVisible();
  await expect(tree.getByRole("link", { name: `Sample Willow Sire ${tag}` })).toHaveAttribute("href", `/horses/a-${sire}`);
  await expect(page.getByTestId("female-line")).toContainText("Sample Dam Dam");
  await checkA11y(page, "horse-pedigree");
  await shot(page, "horse-pedigree");

  // Typing a different sire by hand takes the old horse's ancestors off.
  await open(page, `/horses/a-${foal}/edit`);
  await page.getByLabel("Sire", { exact: true }).fill("Sample Other Sire");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Your changes show below.")).toBeVisible({ timeout: 20_000 });
  await open(page, `/horses/a-${foal}/pedigree`);
  await expect(page.getByTestId("inbreeding")).toContainText("0.00%");

  await open(page, `/horses/a-${sire}/pedigree`);
  await page.getByRole("link", { name: "Compare with another horse" }).click();
  await page.waitForLoadState("networkidle");
  await expect(page.getByLabel("Horse 1", { exact: true })).toHaveValue(`a-${sire}`);
  await page.getByLabel("Horse 2", { exact: true }).selectOption(`a-${dam}`);
  await page.getByRole("button", { name: "Compare" }).click();
  await expect(page.getByTestId("compare")).toContainText("$500.00", { timeout: 20_000 });
  await expect(page.getByRole("link", { name: /See what a foal of/ })).toBeVisible();
  await checkA11y(page, "horse-compare");
  await shot(page, "horse-compare");
});

test("a registry horse shows its tree, brothers and sisters, and where they come from", async ({ page }) => {
  await signUpMember(page, "pedreg");
  await open(page, "/horses/39616/pedigree?name=SAMPLE%20DUSTY%20ECHO");
  await expect(page.getByRole("heading", { name: "Pedigree of SAMPLE DUSTY ECHO" })).toBeVisible();
  await expect(page.getByTestId("inbreeding")).toContainText("6 of 30 ancestors are on file");
  await expect(page.getByText("Fill in or fix an ancestor")).toHaveCount(0);
  await open(page, "/horses/900001/pedigree?name=SAMPLE%20FOAL%20BY%20ACRES&back=3");
  await expect(page.getByRole("link", { name: "3 generations" })).toHaveAttribute("aria-current", "true");
});
