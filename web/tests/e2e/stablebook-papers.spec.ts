import { test, expect, type Page } from "@playwright/test";
import { checkA11y, pageAlert, signUpMember, sql } from "./helpers";

// HorseGPT papers, the public code check, and a DNA parentage test from asking to result.
test.setTimeout(180_000);
test.use({ actionTimeout: 15_000 });
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
const open = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });
const setOrders = (on: boolean) => sql(`update horsegpt.system_settings set value = to_jsonb($1::boolean) where key = 'horse_dna_orders_on'`, [on]);

async function makePapers(page: Page) {
  await page.getByRole("button", { name: /^Make (new )?papers$/ }).click();
  await expect(page.getByText("Papers made.")).toBeVisible({ timeout: 20_000 });
}

test("make papers, check them signed out, and see them change, get replaced and stop", async ({ browser }) => {
  const use = test.info().project.use;
  const page = await (await browser.newContext(use)).newPage();
  const email = await signUpMember(page, "papers");
  const [{ id: me }] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  const [{ id }] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, foal_year, visibility) values ($1, 'Sample Paper Moon', 2018, 'members') returning id`, [me]);
  const papers = `/horses/a-${id}/papers`;

  await open(page, papers);
  await page.getByRole("button", { name: "Make papers" }).click();
  await expect(pageAlert(page)).toContainText("Fill in the horse’s sex, color first");
  await sql(`update horsegpt.animals set sex = 'mare', color = 'Bay', sire = 'Sample Sire', dam = 'Sample Dam' where id = $1`, [id]);
  await open(page, papers);
  await makePapers(page);
  const code = page.getByTestId("paper-code");
  await expect(code).toHaveText(/^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/);
  const first = (await code.textContent()) ?? "";
  await expect(page.getByTestId("paper-sheet")).toContainText("not checked by DNA");
  await checkA11y(page, "horse-papers");
  await shot(page, "horse-papers");
  // Made two days ago: the owners listed are today's, so today's date stands beside them and the day it was made has its own line.
  await sql(`update horsegpt.horse_papers set created_at = created_at - interval '2 days' where animal_id = $1`, [id]);
  await open(page, papers);
  const sheet = page.getByTestId("paper-sheet");
  const [{ now, made }] = await sql<{ now: string; made: string }>(`select to_char(now() at time zone 'America/Denver', 'Mon FMDD, YYYY') now, to_char((now() - interval '2 days') at time zone 'America/Denver', 'Mon FMDD, YYYY') made`);
  await expect(sheet).toContainText(`Owner on ${now}`);
  await expect(sheet).toContainText(`Papers made on ${made}`);

  const visitor = await (await browser.newContext(use)).newPage();
  await open(visitor, `/paper/${first}`);
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("These papers are current");
  await expect(visitor.getByRole("main")).toContainText("Sample Paper Moon");
  await checkA11y(visitor, "paper-check");
  await shot(visitor, "paper-check");
  await open(visitor, "/paper/nothing");
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("No papers have this code");

  await sql(`update horsegpt.animals set color = 'Sorrel' where id = $1`, [id]);
  await open(visitor, `/paper/${first}`);
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("The horse’s page has changed");

  await open(page, papers);
  await makePapers(page);
  await expect(code).not.toHaveText(first);
  const second = (await code.textContent()) ?? "";
  await open(visitor, `/paper/${first}`);
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("There are newer papers");

  await page.getByRole("button", { name: "Stop these papers" }).click();
  await expect(page.getByText("Stopped. Anyone who checks")).toBeVisible({ timeout: 20_000 });
  await open(visitor, `/paper/${second}`);
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText("The owner stopped these papers");

  const stranger = await (await browser.newContext(use)).newPage();
  await signUpMember(stranger, "papersother");
  await open(stranger, papers);
  await expect(stranger.getByText("You can't make papers for this horse")).toBeVisible();
  await expect(stranger.getByTestId("paper-sheet")).toHaveCount(0);
});

test("ask for a DNA test, staff enter a match, and new papers say the parents were checked", async ({ browser }) => {
  const use = test.info().project.use;
  const page = await (await browser.newContext(use)).newPage();
  const colt = `Sample Tested Colt ${Date.now()}`;
  const email = await signUpMember(page, "dnaorder");
  const [{ id: me }] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  const [{ id }] = await sql<{ id: string }>(
    `insert into horsegpt.animals (owner_id, name, sex, color, foal_year, sire, dam, visibility) values ($1, $2, 'colt', 'Bay', 2024, 'Sample Sire', 'Sample Dam', 'members') returning id`, [me, colt]);
  const staff = await (await browser.newContext(use)).newPage();
  const staffEmail = await signUpMember(staff, "dnastaff");
  const [{ id: admin }] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [staffEmail]);
  await sql(`insert into horsegpt.admins (user_id) values ($1) on conflict do nothing`, [admin]);
  try {
    await sql(`insert into horsegpt.stablebook_dna_prices (lab_key, lab_label, price_cents, status) values ('sample_lab', 'Sample Lab', 4500, 'active') on conflict (lab_key) do update set status = 'active', price_cents = 4500`);
    await setOrders(true);
    const papers = `/horses/a-${id}/papers`;
    await open(page, papers);
    await page.getByLabel("Lab and price").selectOption("sample_lab");
    await page.getByRole("button", { name: "Ask for the test" }).click();
    const order = page.getByTestId("dna-order");
    await expect(order).toContainText("Asked for", { timeout: 20_000 });

    await open(staff, "/admin/dna");
    const row = staff.getByTestId("admin-dna-order").filter({ hasText: colt });
    await row.getByLabel("Lab number").fill("SAMPLE-1");
    await row.getByLabel("Reason (saved in the audit log)").first().fill("Sample arranged with the lab");
    await row.getByRole("button", { name: "Ready for the sample" }).click();
    await expect(row.getByLabel("What the lab found")).toBeVisible({ timeout: 20_000 });

    await open(page, papers);
    await page.getByRole("button", { name: "I mailed the sample" }).click();
    await expect(order.locator('[aria-current="step"]')).toHaveText("At the lab", { timeout: 20_000 });

    await open(staff, "/admin/dna");
    await row.getByLabel("What the lab found").selectOption("match");
    await row.getByLabel("Reason (saved in the audit log)").first().fill("Sample result from the lab");
    await row.getByRole("button", { name: "Save the result" }).click();
    await expect(row.getByRole("paragraph").filter({ hasText: "Matches the sire and the dam" })).toBeVisible({ timeout: 20_000 });
    await checkA11y(staff, "admin-dna");
    await shot(staff, "admin-dna");

    await open(page, papers);
    await expect(order).toContainText("Matches the sire and the dam");
    await makePapers(page);
    await expect(page.getByTestId("paper-sheet")).toContainText("Sire and dam checked by a DNA lab");
    await shot(page, "horse-papers-dna");
  } finally {
    await setOrders(false);
    await sql(`delete from horsegpt.admins where user_id = $1`, [admin]);
  }
});
