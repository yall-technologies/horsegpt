import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// A named ancestor's page, and the pedigree as a picture.
test.setTimeout(100_000);
test.use({ actionTimeout: 15_000 });
const open = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });

test("tap a typed sire to see its foals, and get the pedigree as a picture", async ({ browser }) => {
  const use = test.info().project.use;
  const page = await (await browser.newContext(use)).newPage();
  const email = await signUpMember(page, "named");
  const [{ id: me }] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  const tag = Date.now().toString().slice(-6);
  const [foal, sire] = [`Sample Named Foal ${tag}`, `Sample Typed Sire ${tag}`];
  const [{ id }] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, sire, dam, visibility) values ($1, $2, $3, $4, 'members') returning id`, [me, foal, sire, `Sample Typed Dam ${tag}`]);

  await open(page, `/horses/a-${id}/pedigree`);
  await page.getByTestId(test.info().project.name === "laptop" ? "tree-wide" : "tree-phone").getByRole("link", { name: sire }).click();
  await expect(page.getByRole("heading", { name: sire })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("named-foals").getByRole("link", { name: foal })).toHaveAttribute("href", `/horses/a-${id}`);
  await checkA11y(page, "horse-named");
  await page.screenshot({ path: test.info().outputPath("horse-named.png"), fullPage: true });

  const picture = `/horses/a-${id}/pedigree/picture?back=4`;
  const mine = await page.request.get(picture);
  expect(mine.status()).toBe(200);
  expect(mine.headers()["content-type"]).toContain("image/png");
  expect(mine.headers()["content-disposition"]).toContain("attachment");

  const visitor = await browser.newContext({ ...use, storageState: undefined });
  expect([401, 302, 307]).toContain((await visitor.request.get(picture, { maxRedirects: 0 })).status());
  const card = async (label: string, parts: string) =>
    (await sql<{ token: string }>(`insert into horsegpt.horse_cards (animal_id, label, ends_on, parts, created_by) values ($1, $2, current_date + 7, $3, $4) returning token`, [id, label, parts, me]))[0]!.token;
  const shown = await visitor.request.get(`/card/${await card("Sample with pedigree", "{pedigree}")}/pedigree`);
  expect(shown.status()).toBe(200);
  expect(shown.headers()["content-type"]).toContain("image/png");
  expect((await visitor.request.get(`/card/${await card("Sample without", "{}")}/pedigree`)).status()).toBe(404);
});
