import { test, expect, type Page } from "@playwright/test";
import { checkA11y, pageAlert, signUpMember, sql } from "./helpers";

// DNA tests, tying a horse to its registry record, and checking a name.
test.setTimeout(100_000);
test.use({ actionTimeout: 15_000 });
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
const open = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });

test("tie the registry record, follow a DNA test to its result, and check a name", async ({ browser }) => {
  const use = test.info().project.use;
  const page = await (await browser.newContext(use)).newPage();
  const email = await signUpMember(page, "dna");
  const [{ id: me }] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  const [{ id }] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, sex, color, foal_year, visibility) values ($1, 'Sample Copper Reed', 'gelding', 'Sorrel', 2016, 'members') returning id`, [me]);

  await open(page, `/horses/a-${id}/dna`);
  const hint = page.getByTestId("record-hint");
  await expect(hint).toContainText("Suggested, 87%");
  await shot(page, "horse-record-hint");
  await hint.getByRole("button", { name: "Yes, that’s my horse" }).click();
  await expect(hint).toContainText("Tied to registry record 39616", { timeout: 20_000 });

  await page.getByLabel("Test", { exact: true }).fill("HERDA");
  await page.getByLabel("Lab", { exact: true }).fill("Sample Lab");
  await page.getByLabel("Sample sent").fill("2026-02-01");
  await page.getByLabel("Result came back").fill("2026-01-01");
  await page.getByRole("button", { name: "Save test" }).click();
  await expect(pageAlert(page)).toContainText("can't come back before");
  await expect(page.getByLabel("Test", { exact: true }), "what was typed stays after a failed save").toHaveValue("HERDA");
  await page.getByLabel("Result came back").fill("");
  await page.getByRole("button", { name: "Save test" }).click();
  await expect(page.getByTestId("dna-tests")).toContainText("Waiting on the lab", { timeout: 20_000 });

  const other = await (await browser.newContext(use)).newPage();
  await signUpMember(other, "dnaother");
  await open(other, `/horses/a-${id}/dna`);
  await expect(other.getByText("No DNA tests here yet.")).toBeVisible();
  await expect(other.getByTestId("record-hint")).toHaveCount(0);

  await page.getByText("Change", { exact: true }).click();
  const change = page.getByTestId("dna-tests");
  await change.getByLabel("Result, as the lab wrote it").fill("N/N");
  await change.getByLabel("Show this to everyone who can see the horse").check();
  await change.getByRole("button", { name: "Save changes" }).click();
  await expect(change).toContainText("HERDA: N/N", { timeout: 20_000 });
  await checkA11y(page, "horse-dna");
  await shot(page, "horse-dna");
  await open(other, `/horses/a-${id}/dna`);
  await expect(other.getByTestId("dna-tests")).toContainText("HERDA: N/N");

  // The tied record brings its ancestors to the pedigree.
  await open(page, `/horses/a-${id}/pedigree`);
  await expect(page.getByTestId("inbreeding")).toContainText("6 of 30 ancestors are on file");

  await open(page, "/horses/names?name=Sample%20Copper%20Reed");
  await expect(page.getByTestId("name-answer")).toContainText("Sample Copper Reed is taken");
  await checkA11y(page, "horse-names");
  await shot(page, "horse-names");
  await page.getByLabel("Name").fill("Sample Quite Unused Name");
  await page.getByRole("button", { name: "Check it" }).click();
  await expect(page.getByTestId("name-answer")).toContainText("Nobody here has Sample Quite Unused Name");
});
