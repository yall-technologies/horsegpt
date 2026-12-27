import { expect, test } from "@playwright/test";
import { checkA11y, pageAlert, sql } from "./helpers";
import { dayFrom, fits, landMember, open, removeTwice, shot, unfold } from "./land-helpers";

// BarnPets from an empty start: add a dog, its shots and care sheet, mark it lost and home again, and share the sheet with a sitter.
test.setTimeout(240_000);
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("a dog gets a page, shots that come back, a care sheet, a spell on the lost list, and can be deleted", async ({ browser }) => {
  const { page } = await landMember(browser, "pets");
  await open(page, "/pets");
  await expect(page.getByRole("heading", { name: "No pets yet" })).toBeVisible();
  await shot(page, "pets-empty");
  await page.getByRole("link", { name: "Add your first pet" }).click();
  await expect(page.getByRole("heading", { name: "Add a pet", level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Name", { exact: true }).fill("Sample Biscuit");
  await page.getByLabel("Breed", { exact: true }).fill("Blue heeler");
  await page.getByLabel("Male or female").selectOption("spayed");
  await page.getByLabel("Day it was born").fill(dayFrom(-800));
  await page.getByLabel("Photo").setInputFiles({ name: "dog.png", mimeType: "image/png", buffer: PNG });
  await page.getByLabel("Who can look at its page").selectOption("private");
  await checkA11y(page, "pets-new");
  await fits(page);
  await shot(page, "pets-new");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Sample Biscuit", level: 1 })).toBeVisible({ timeout: 30_000 });
  const petPage = new URL(page.url()).pathname;
  await expect(page.getByText("2 years old")).toBeVisible();
  await expect(page.getByRole("img", { name: "Photo of Sample Biscuit" })).toBeVisible();
  await page.waitForLoadState("networkidle");

  // A shot that comes back every year, then done today.
  let form = await unfold(page, "Add care");
  await form.getByLabel("What it was").fill("Sample rabies shot");
  await form.getByLabel("Day it was done").fill(dayFrom(-360));
  await form.getByLabel("Or again every so many days").fill("often");
  await form.getByRole("button", { name: "Save care" }).click();
  await expect(pageAlert(page)).toContainText("Type how many days as a number");
  await form.getByLabel("Or again every so many days").fill("365");
  await form.getByRole("button", { name: "Save care" }).click();
  const due = page.getByRole("list", { name: "Due" }).getByRole("listitem").filter({ hasText: "Sample rabies shot" });
  await expect(due).toContainText("In 5 days");
  form = await unfold(page, "Fill in the care sheet");
  await form.getByLabel("Feeding").fill("Two cups, twice a day");
  await form.getByLabel("Vet's phone").fill("555-0100");
  await form.getByRole("button", { name: "Save these notes" }).click();
  await expect(page.getByRole("definition").filter({ hasText: "Two cups, twice a day" })).toBeVisible();
  await checkA11y(page, "pets-page");
  await fits(page);
  await shot(page, "pets-page");

  // The home screen lists what's coming, and marks it done.
  await open(page, "/pets");
  const soon = page.getByRole("region", { name: "Care coming up" }).getByRole("listitem");
  await expect(soon).toContainText("Sample rabies shot");
  await checkA11y(page, "pets-home");
  await fits(page);
  await shot(page, "pets-home");
  await soon.getByRole("button", { name: "Done today" }).click();
  await expect(page.getByRole("region", { name: "Care coming up" })).toContainText("Nothing is due in this many days: 30");
  await page.getByRole("link", { name: "Sample Biscuit" }).click();
  await expect(page.getByRole("list", { name: "Due" })).toContainText("In 1 year");

  // Lost, then home.
  await page.waitForLoadState("networkidle");
  form = await unfold(page, "It's lost");
  await form.getByLabel("Where it was last seen").fill("Sample creek road");
  await form.getByLabel("State").selectOption("TX");
  await form.getByRole("button", { name: "Put it on the lost list" }).click();
  await expect(page.getByRole("heading", { name: "Lost", exact: true })).toBeVisible();
  await open(page, "/pets/lost?state=TX");
  await expect(page.getByRole("listitem").filter({ hasText: "Sample Biscuit" }).first()).toContainText("Sample creek road");
  await checkA11y(page, "pets-lost");
  await fits(page);
  await shot(page, "pets-lost");
  await open(page, petPage);
  await expect(page.getByRole("button", { name: "It's home" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "It's home" }).click();
  await expect(page.getByRole("heading", { name: "Lost", exact: true })).toHaveCount(0);

  // Gone to live somewhere else: its reminders stop, its page stays. Then deleted.
  form = await unfold(page, "Change it");
  await form.getByLabel(/Lives somewhere else now/).check();
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Lives somewhere else now.", { exact: true })).toBeVisible();
  await expect(page.getByRole("list", { name: "Due" })).toHaveCount(0);
  await page.reload({ waitUntil: "networkidle" });
  await unfold(page, "Change it");
  await removeTwice(page, "Delete this pet and all its care", "Tap again to delete it all");
  await expect(page).toHaveURL(/\/pets$/);
  await expect(page.getByRole("heading", { name: "No pets yet" })).toBeVisible();
});

test("a sitter sees the care sheet and writes in it until the owner stops it; other members see the page only", async ({ browser }) => {
  const owner = await landMember(browser, "petowner"), sitter = await landMember(browser, "petsitter"), other = await landMember(browser, "petother");
  const handle = `sit${Date.now().toString(36)}`;
  await sql("delete from horsegpt.handles where target_id = $1", [sitter.id]);
  await sql("insert into horsegpt.handles (handle, target_kind, target_id, owner_id) values ($1, 'member', $2, $2)", [handle, sitter.id]);
  const [{ id }] = await sql<{ id: string }>("insert into horsegpt.barnpets_animals (owner_id, name, pet_kind) values ($1, 'Sample Clover', 'Goat') returning id", [owner.id]);
  await sql("insert into horsegpt.barnpets_private (owner_id, pet_id, feed_notes) values ($1, $2, 'Sample hay and minerals')", [owner.id, id]);
  await open(other.page, `/pets/${id}`);
  await expect(other.page.getByRole("heading", { name: "Sample Clover", level: 1 })).toBeVisible();
  await expect(other.page.getByText("Belongs to")).toBeVisible();
  await expect(other.page.getByText("Sample hay and minerals")).toHaveCount(0);
  await expect(other.page.getByRole("heading", { name: "Care", exact: true })).toHaveCount(0);

  await open(owner.page, "/pets/sitting");
  let form = await unfold(owner.page, "Pick a sitter");
  await form.getByLabel("Sitter's @name").fill(`@${handle}`);
  await form.getByLabel("Sample Clover").check();
  await form.getByLabel("Last day").fill(dayFrom(2));
  await form.getByLabel("About the house").fill("Sample: shut the yard gate");
  await form.getByRole("button", { name: "Share the care sheet" }).click();
  await expect(owner.page.getByText("Open to them now")).toBeVisible();
  await checkA11y(owner.page, "pets-sitting");
  await fits(owner.page);
  await shot(owner.page, "pets-sitting");

  await open(sitter.page, "/pets/sitting");
  await expect(sitter.page.getByText("Sample: shut the yard gate")).toBeVisible();
  await sitter.page.getByRole("link", { name: "Sample Clover" }).click();
  await expect(sitter.page.getByText("Sample hay and minerals")).toBeVisible();
  await expect(sitter.page.locator("summary", { hasText: "Change it" })).toHaveCount(0);
  await sitter.page.waitForLoadState("networkidle");
  form = await unfold(sitter.page, "Write down what you did");
  await form.getByLabel("What kind").selectOption("feeding");
  await form.getByLabel("What you did").fill("Sample morning feed");
  await form.getByRole("button", { name: "Write it down" }).click();
  await expect(sitter.page.locator("summary", { hasText: "Care so far (1)" })).toBeVisible();
  await fits(sitter.page);
  await shot(sitter.page, "pets-sitter");

  await open(owner.page, `/pets/${id}`);
  form = await unfold(owner.page, "Care so far");
  await expect(form).toContainText("Written down by");
  await open(owner.page, "/pets/sitting");
  await removeTwice(owner.page, "Stop sharing", "Tap again to stop");
  await expect(owner.page.getByText("Stopped", { exact: true })).toBeVisible();
  await sitter.page.reload({ waitUntil: "networkidle" });
  await expect(sitter.page.getByRole("heading", { name: "Sample Clover", level: 1 })).toBeVisible();
  await expect(sitter.page.getByText("Sample hay and minerals")).toHaveCount(0);
});

test("BarnPets reads in Spanish", async ({ browser }) => {
  const { page, id: me } = await landMember(browser, "petes");
  const [{ id }] = await sql<{ id: string }>("insert into horsegpt.barnpets_animals (owner_id, name, pet_kind, born_on) values ($1, 'Canela', 'Dog', current_date - 1200) returning id", [me]);
  await page.context().addCookies([{ name: "hg_lang", value: "es", url: new URL(page.url()).origin }]);
  await open(page, `/pets/${id}`);
  await expect(page.getByRole("heading", { name: "Hoja de cuidado" })).toBeVisible();
  await expect(page.getByText("3 años")).toBeVisible();
  await fits(page);
  await shot(page, "pets-es");
});

test("BarnPets can be switched off, and the words say so", async ({ browser }) => {
  const { page } = await landMember(browser, "petoff");
  const flag = (on: boolean) => sql("update horsegpt.feature_flags set enabled = $1 where key = 'app_barnpets'", [on]);
  try {
    await flag(false);
    await expect(async () => { await open(page, "/pets"); await expect(page.getByText("BarnPets is off right now")).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 60_000 });
  } finally { await flag(true); }
});
