import { expect, test } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";
import { healthRecord } from "./horse-health-seed";
import { member } from "./w2c-member";

// A report sent to somebody with no account: they read it and write back, the owner keeps the note, then ends the link.
const HORSE = "Sample Pepper";

test("a shared report: the vet opens it, writes back, the owner keeps the note and takes the link back", async ({ page, browser }) => {
  const id = (await member(page, "hhlink", { horses: [HORSE] }))[HORSE];
  await healthRecord(id, { kind: "vet_visit", title: "Sample checkup", details: { findings: "Sound at the trot" } });
  await healthRecord(id, { kind: "injury", title: "Private scrape", onlyMe: true });
  await page.goto(`/care/${id}/report`);
  await page.getByLabel(/Who it's for/).fill("Sample clinic");
  await page.getByRole("button", { name: "Make a link" }).click();
  await expect(page.getByText(/^The link is ready/)).toBeVisible();
  await checkA11y(page, "link ready");
  const url = await page.getByLabel("Your link").inputValue();

  const visitor = await (await browser.newContext()).newPage();
  const here = new URL(new URL(url).pathname, page.url()).href;
  await visitor.goto(here);
  await expect(visitor.getByText("Sample checkup").first()).toBeVisible();
  await expect(visitor.getByText("Private scrape")).toHaveCount(0);
  await checkA11y(visitor, "shared report");
  await visitor.getByLabel("Your name").fill("Dr. Sample");
  await visitor.getByLabel("Your note").fill("Recheck in two weeks");
  await visitor.getByRole("button", { name: "Send the note" }).click();
  await expect(visitor.getByRole("heading", { level: 1 })).toBeVisible();

  await page.goto("/health");
  await expect(page.getByText(`A note came back about ${HORSE}`)).toBeVisible();
  await page.getByRole("link", { name: /^Read it/ }).click();
  await expect(page.getByText("Recheck in two weeks")).toBeVisible();
  await expect(page.getByText(/^Opened/)).toBeVisible();
  await page.getByRole("button", { name: "Put it on the horse" }).click();
  await expect(page.getByRole("link", { name: "On the horse's record" })).toBeVisible();
  const kept = await sql<{ kind: string }>("select kind from horsegpt.care_records where animal_id = $1 and details ->> 'findings' = 'Recheck in two weeks'", [id]);
  expect(kept).toEqual([{ kind: "vet_visit" }]);

  await page.getByRole("button", { name: /^Take it back/ }).click();
  await expect(page.getByText("Ended")).toBeVisible();
  const after = await visitor.goto(here);
  expect(after?.status()).toBe(404);
  await expect(visitor.getByText("Sample checkup")).toHaveCount(0);
  await visitor.context().close();
});

test("a helper's link: the owner sees who made it, hears it is still out when hiding a record, and ends it", async ({ page, browser }) => {
  const id = (await member(page, "hhown2", { horses: [HORSE] }))[HORSE];
  await sql("update horsegpt.animals set visibility = 'private' where id = $1", [id]);
  await healthRecord(id, { kind: "vet_visit", title: "Sample checkup" });
  const helper = await (await browser.newContext(test.info().project.use)).newPage();
  const email = await signUpMember(helper, "hhhelp");
  await sql("update horsegpt.accounts set first_name = 'Sample', last_name = 'Helper' where user_id = (select id from auth.users where email = $1)", [email]);
  await sql("insert into horsegpt.horse_shares (animal_id, user_id, role, can_see_health, can_edit, granted_by) select $1, u.id, 'vet', true, true, a.owner_id from auth.users u, horsegpt.animals a where u.email = $2 and a.id = $1", [id, email]);
  // This horse is private, so a helper's photo couldn't be kept: the button isn't there.
  await helper.goto(`/care/${id}?tab=vet`);
  await helper.getByRole("button", { name: /^Change/ }).first().click();
  await expect(helper.getByRole("dialog").getByRole("button", { name: "History" })).toBeVisible();
  await expect(helper.getByRole("dialog").getByRole("button", { name: "Photos" })).toHaveCount(0);
  await helper.goto(`/care/${id}/report`);
  await helper.getByRole("button", { name: "Make a link" }).click();
  await expect(helper.getByText(/^The link is ready/)).toBeVisible();
  const made = new URL(await helper.getByLabel("Your link").inputValue()).pathname;

  await page.goto(`/care/${id}?tab=vet`);
  await page.getByRole("button", { name: /^Change/ }).first().click();
  const menu = page.getByRole("dialog");
  await menu.getByLabel(/Keep this one to myself/).check();
  await menu.getByRole("button", { name: "Save the change" }).click();
  await expect(menu.getByText(/Links to this horse's records are still working/)).toBeVisible();
  // While the helper can't see the records, the link doesn't open: it says so to them, and the owner's list leaves it out.
  const helperSees = (yes: boolean) => sql("update horsegpt.horse_shares set can_see_health = $2 where animal_id = $1", [id, yes]);
  await helperSees(false);
  await helper.goto(`/care/${id}/report`);
  await expect(helper.locator("#links").getByText("Ended")).toBeVisible();
  await page.goto(`/care/${id}/report`);
  await expect(page.getByRole("heading", { name: "Share this report" })).toBeVisible();
  await expect(page.getByText(/^By Sample .*, made/)).toHaveCount(0);
  await helperSees(true);
  await page.reload();
  await expect(page.getByText(/^By Sample .*, made/)).toBeVisible();
  await checkA11y(page, "owner sees every link");
  await page.getByRole("button", { name: /^Take it back/ }).click();
  await expect(page.getByText("Ended")).toBeVisible();
  // Closed on every way in, a note with nothing in it too.
  const at = new URL(made, page.url()).href;
  expect((await page.request.get(at)).status()).toBe(404);
  const again = await page.request.post(at, { form: { name: "", note: "" }, headers: { origin: new URL(at).origin } });
  expect([again.status(), (await again.text()).includes("Sample checkup")]).toEqual([404, false]);
  await helper.context().close();
});
