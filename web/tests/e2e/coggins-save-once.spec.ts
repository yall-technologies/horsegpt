import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// A second tap on Save must not make a second Coggins record. Until 2026-12-28 the Result box went back to
// "Not shown" after a save, so tapping again saved the same paper with no result: a positive lost its warning
// (on screen and at the show gate) and a negative lost its good result. All data here is made up.

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEklEQVR4nGP4z8AARAwMDAwMAD/sA/1Aq2GRAAAAAElFTkSuQmCC", "base64");

async function memberWithHorses(page: Page, tag: string, ...names: string[]) {
  const email = await signUpMember(page, tag);
  const [{ id: me }] = await sql<{ id: string }>("select id from auth.users where email = lower($1)", [email]);
  const ids: string[] = [];
  for (const name of names) {
    const id = randomUUID(); ids.push(id);
    await sql("insert into horsegpt.animals (id, owner_id, name, sex) values ($1, $2, $3, 'gelding')", [id, me, name]);
  }
  return { me, ids };
}

const records = (horseId: string) => sql<{ result: string | null; vet: string | null }>(
  `select details->>'result' as result, details->>'givenBy' as vet from horsegpt.care_records
   where animal_id = $1 and kind = 'coggins' order by created_at`, [horseId]);

const formOf = (page: Page) => page.getByRole("form", { name: "Check the Coggins and save" });

async function typePaper(page: Page, result: "negative" | "positive") {
  await page.getByRole("button", { name: "Type it instead" }).click();
  const form = formOf(page);
  await form.getByLabel("Test date (blood drawn)").fill("2026-11-02");
  await form.getByLabel("Result").selectOption(result);
  await form.getByLabel("Vet").fill("Sample Vet");
  return form;
}

// Tap Save, wait for the save, then try hard to save the same paper again: a tap on the button and Enter in a box.
// The wait at the end gives a wrong second save time to land before the records are counted.
async function saveThenTapAgain(page: Page) {
  const form = formOf(page);
  const button = form.locator("button[type=submit]");
  await button.click();
  await expect(form.getByRole("status")).toContainText(/^Saved: .*Coggins, tested/, { timeout: 20_000 });
  await button.click({ force: true });
  await form.getByLabel("Vet").press("Enter");
  await page.waitForTimeout(3000);
}

/** The person running a show checks the horse in: what the gate tells them about its papers. */
async function gateSays(page: Page, me: string, horseId: string) {
  const event = randomUUID(), cls = randomUUID();
  const claims = `select set_config('request.jwt.claims', '{"sub":"${me}","role":"authenticated"}', true);`;
  await sql(`begin; ${claims} insert into horsegpt.producer_applications (user_id, org_name, status) values ('${me}', 'Sample Producer', 'pending'); commit;`);
  await sql("update horsegpt.producer_applications set status = 'approved', reviewed_at = now() where user_id = $1", [me]);
  await sql(`begin; ${claims}
    insert into horsegpt.events (id, owner_id, name, slug, starts_on, status) values ('${event}', '${me}', 'Sample Show', 'gate-${event}', current_date, 'published');
    insert into horsegpt.classes (id, event_id, name) values ('${cls}', '${event}', 'Sample Class');
    insert into horsegpt.entries (event_id, class_id, entrant_id, animal_id, horse_name, rider_name, back_number, status) values ('${event}', '${cls}', '${me}', '${horseId}', 'Sample Horse', 'Sample Rider', '301', 'entered');
    commit;`);
  await page.goto(`/producer/events/${event}/checkin`);
  await page.getByLabel("Back number or entry code").fill("301");
  await page.getByRole("button", { name: "Check in" }).click();
  return page.getByRole("status").filter({ hasText: "on Sample Horse" });
}

test.describe("Coggins: saving once", () => {
  test.describe.configure({ timeout: 90_000 }); // each one saves, waits out a wrong second save, and opens the gate
  test("a saved positive stays on screen with its warning, and a second tap saves nothing", async ({ page }) => {
    const { me, ids: [horse] } = await memberWithHorses(page, "cg-once-pos", "Sample Horse");
    await page.goto(`/health/coggins?horse=${horse}`);
    const form = await typePaper(page, "positive");
    await saveThenTapAgain(page);

    expect(await records(horse)).toEqual([{ result: "positive", vet: "Sample Vet" }]);
    await expect(form.getByLabel("Result")).toHaveValue("positive");
    await expect(form.getByRole("button", { name: "Saved", exact: true })).toBeDisabled();
    await expect(form.getByRole("status")).toContainText("It reads POSITIVE: call your vet now");
    await expect(form.getByRole("status")).toHaveClass(/bg-error-soft/);
    await checkA11y(page, "coggins saved positive");

    await expect(await gateSays(page, me, horse)).toContainText("came back positive: keep this horse away");
  });

  test("a saved negative keeps its result, and a second tap saves nothing", async ({ page }) => {
    const { me, ids: [horse] } = await memberWithHorses(page, "cg-once-neg", "Sample Horse");
    await page.goto(`/health/coggins?horse=${horse}`);
    const input = page.getByTestId("coggins-file");
    await expect(async () => { // the input only listens once the page is ready
      await input.setInputFiles({ name: "coggins.png", mimeType: "image/png", buffer: PNG });
      await expect(input).toHaveValue("");
    }).toPass({ timeout: 10_000 });
    await expect(page.getByRole("status").filter({ hasText: "Check what the AI read" })).toBeVisible({ timeout: 30_000 });
    const form = formOf(page);
    await expect(form.getByLabel("Result")).toHaveValue("negative");
    await saveThenTapAgain(page);

    expect((await records(horse)).map((r) => r.result)).toEqual(["negative"]);
    await expect(form.getByLabel("Result")).toHaveValue("negative");
    await expect(form.getByRole("button", { name: "Saved", exact: true })).toBeDisabled();
    await expect(await gateSays(page, me, horse)).toContainText("Coggins good until");
  });

  test("a change made on purpose can be saved, and what shows is what was saved", async ({ page }) => {
    const { ids: [horse] } = await memberWithHorses(page, "cg-once-fix", "Sample Horse");
    await page.goto(`/health/coggins?horse=${horse}`);
    const form = await typePaper(page, "negative");
    await saveThenTapAgain(page);

    await form.getByLabel("Result").selectOption("positive");
    await expect(form.getByText("Saving again adds a second record")).toBeVisible();
    await form.getByRole("button", { name: "Save again" }).click();
    await expect(form.getByRole("status")).toContainText("call your vet now", { timeout: 20_000 });
    await expect(form.getByLabel("Result")).toHaveValue("positive");

    await form.getByLabel("Vet").fill("Second Vet");
    await form.getByRole("button", { name: "Save again" }).click();
    await expect(form.getByRole("button", { name: "Saved", exact: true })).toBeDisabled({ timeout: 20_000 });
    await expect(form.getByLabel("Result")).toHaveValue("positive");
    expect(await records(horse)).toEqual([
      { result: "negative", vet: "Sample Vet" }, { result: "positive", vet: "Sample Vet" }, { result: "positive", vet: "Second Vet" }]);

    // A save that is refused must not take the warning away: the positive is still saved.
    await form.getByLabel("Good until").fill("2026-01-01");
    await form.getByRole("button", { name: "Save again" }).click();
    await expect(form.getByRole("alert")).toBeVisible({ timeout: 20_000 });
    await expect(form.getByRole("status")).toContainText("call your vet now");
    await expect(form.getByLabel("Result")).toHaveValue("positive");
  });

  test("the next paper starts clean, and a saved paper can't go on another horse", async ({ page }) => {
    const { ids: [first, second] } = await memberWithHorses(page, "cg-once-next", "Sample Horse One", "Sample Horse Two");
    await page.goto("/health/coggins");
    await page.getByLabel("Horse", { exact: true }).selectOption(first);
    const form = await typePaper(page, "positive");
    await saveThenTapAgain(page);

    await page.getByLabel("Horse", { exact: true }).selectOption(second);
    await expect(form.getByRole("button", { name: "Saved", exact: true })).toBeDisabled();
    await expect(form.getByText("This paper was saved for another horse")).toBeVisible();

    await page.getByRole("button", { name: "Type another paper" }).click();
    await expect(form.getByLabel("Test date (blood drawn)")).toHaveValue("");
    await expect(form.getByLabel("Result")).toHaveValue("");
    await expect(form.getByLabel("Vet")).toHaveValue("");
    await expect(form.getByRole("status")).toHaveCount(0);
    await expect(form.getByRole("button", { name: "Save Coggins" })).toBeEnabled();
    expect(await records(second)).toEqual([]);
  });
});
