import { expect, test, type Page } from "@playwright/test";
import { checkA11y, pageAlert, sql } from "./helpers";
import { dayFrom, farmFor, fits, landMember, open, removeTwice, shot, unfold } from "./land-helpers";

// SafeHaven from an empty start: a horse comes in, stays at a foster home, is cared for and goes home with a signed agreement; retired horses; and a private request for help.
test.setTimeout(300_000);
const giveHandle = async (id: string, tag: string) => {
  const handle = `${tag}${Date.now().toString(36)}`;
  await sql("delete from horsegpt.handles where target_id = $1", [id]);
  await sql("insert into horsegpt.handles (handle, target_kind, target_id, owner_id) values ($1, 'member', $2, $2)", [handle, id]);
  return handle;
};
const horseFor = async (owner: string, name: string, more: { farm?: string } = {}) =>
  (await sql<{ id: string }>("insert into horsegpt.safehaven_cases (owner_id, title, horse_name, stage, farm_id) values ($1, $2, $2, 'ready', $3) returning id", [owner, name, more.farm ?? null]))[0].id;
const look = async (page: Page, name: string) => { await checkA11y(page, name); await fits(page); await shot(page, name); };

test("a horse comes in, is cared for, and goes home when the adopter signs", async ({ browser }) => {
  const rescue = await landMember(browser, "saferesc"), adopter = await landMember(browser, "safeadop"), handle = await giveHandle(adopter.id, "ad");
  const { page } = rescue;
  await open(page, "/community/rescue");
  await page.getByRole("link", { name: "Run a rescue" }).click();
  await expect(page.getByText("No horses here now")).toBeVisible();
  await look(page, "safe-empty");

  await open(page, "/rescue/office/fosters");
  let form = await unfold(page, "Add a foster home");
  await form.getByLabel("Name", { exact: true }).fill("Sample Foster");
  await form.getByLabel("How many horses they can take").fill("two");
  await form.getByRole("button", { name: "Add this home" }).click();
  await expect(pageAlert(page)).toContainText("as a number");
  await form.getByLabel("How many horses they can take").fill("2");
  await form.getByLabel("Phone").fill("555 0100");
  await form.getByLabel("State").selectOption("TX");
  await form.getByRole("button", { name: "Add this home" }).click();
  const homes = page.getByRole("list", { name: "Foster homes" });
  await expect(homes).toContainText("Sample Foster");
  await expect(homes.getByRole("link", { name: "555 0100" })).toHaveAttribute("href", "tel:5550100");

  await open(page, "/rescue/office");
  await page.getByRole("link", { name: "Take in a horse" }).first().click();
  await page.getByLabel("Horse's name").fill("Sample Willow");
  await page.getByLabel("How it came to you").selectOption("stray");
  await page.getByLabel("Adoption fee").fill("400");
  await page.getByLabel("Foster home").selectOption({ label: "Sample Foster" });
  await page.getByLabel("How it looked when it came in").fill("Thin, long feet.");
  await look(page, "safe-new");
  await page.getByRole("button", { name: "Take in this horse" }).click();
  await expect(page.getByRole("heading", { name: "Sample Willow", level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "Foster home" })).toContainText("Sample Foster");
  const file = page.url();

  form = await unfold(page, "Write down care or a cost");
  await form.getByLabel("What it cost").fill("85.50");
  await form.getByLabel("What was done").fill("Sample first exam");
  await form.getByRole("button", { name: "Write it down" }).click();
  await expect(page.getByRole("region", { name: "Care and costs" })).toContainText("Spent so far: $85.50");
  form = await unfold(page, "Write a check-in");
  await form.getByLabel("Next day to check").fill(dayFrom(4));
  await form.getByRole("button", { name: "Save the check-in" }).click();
  await expect(page.getByRole("region", { name: "Check-ins" })).toContainText("In 4 days");
  form = await unfold(page, "Move it to another stage");
  await form.getByLabel("Stage").selectOption("ready");
  await form.getByRole("button", { name: "Save the stage" }).click();
  const stands = page.getByRole("region", { name: "Where it stands" });
  await expect(stands.getByText("Ready for a home", { exact: true }).first()).toBeVisible();

  form = await unfold(page, "Send an adoption agreement");
  await expect(form.getByLabel("What you both agree to")).toHaveValue(/proper food/);
  await form.getByLabel("Adopter's @name on HorseGPT").fill(`@${handle}`);
  await form.getByRole("button", { name: "Send it" }).click();
  await expect(page.getByText("An agreement is waiting for an answer.")).toBeVisible();
  await look(page, "safe-horse");
  await open(page, "/rescue/office");
  await expect(page.getByRole("region", { name: "Check-ins coming up" })).toContainText("Sample Willow");
  await expect(page.getByRole("region", { name: "Home picked, not signed yet" })).toContainText("$400");
  await look(page, "safe-office");

  // The adopter reads it, forgets the name, then signs.
  await open(adopter.page, "/rescue/office");
  await adopter.page.getByRole("region", { name: "Adoption agreements waiting for your answer" }).getByRole("link", { name: "Sample Willow" }).click();
  await expect(adopter.page.getByText("proper food")).toBeVisible();
  await look(adopter.page, "safe-agreement");
  await adopter.page.getByLabel("Type your full name to say yes").fill("Al");
  await adopter.page.getByRole("button", { name: "Yes, I agree" }).click();
  await expect(pageAlert(adopter.page)).toContainText("Type your full name");
  await adopter.page.getByLabel("Type your full name to say yes").fill("Sample Adopter");
  await adopter.page.getByRole("button", { name: "Yes, I agree" }).click();
  await expect(adopter.page.getByText("Signed by Sample Adopter")).toBeVisible();
  await open(adopter.page, file);
  await expect(adopter.page.getByText("Thin, long feet.")).toHaveCount(0);

  await open(page, file);
  await expect(stands.getByText("Adopted", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Adoption agreements" })).toContainText("Said yes");
  await expect(page.locator("summary", { hasText: "Send an adoption agreement" })).toHaveCount(0);

  // The file is deleted; the adopter keeps the signed agreement.
  await unfold(page, "Change this horse's file");
  await removeTwice(page, "Delete this horse's file and notes", "Tap again to delete it all");
  await expect(page.getByText("No horses here now")).toBeVisible();
  await open(adopter.page, "/rescue/office");
  await unfold(adopter.page, "Agreements you said yes to");
  await adopter.page.getByRole("link", { name: "Sample Willow" }).click();
  await expect(adopter.page.getByText("Signed by Sample Adopter")).toBeVisible();
});

test("a farm helper cares for a horse but can't send an agreement or delete it, and a stranger sees nothing", async ({ browser }) => {
  const owner = await landMember(browser, "safeown"), helper = await landMember(browser, "safehelp"), stranger = await landMember(browser, "safestr");
  const farm = await farmFor(owner.id, helper.id, { edit: true, money: false }), horse = await horseFor(owner.id, "Sample Juniper", { farm });
  await open(helper.page, `/rescue/office/${horse}`);
  await expect(helper.page.getByRole("heading", { name: "Sample Juniper", level: 1 })).toBeVisible();
  await expect(helper.page.locator("summary", { hasText: "Send an adoption agreement" })).toHaveCount(0);
  let form = await unfold(helper.page, "Write down care or a cost");
  await form.getByLabel("What was done").fill("Sample feet trimmed");
  await form.getByRole("button", { name: "Write it down" }).click();
  await expect(helper.page.getByRole("region", { name: "Care and costs" })).toContainText("Sample feet trimmed");
  form = await unfold(helper.page, "Change this horse's file");
  await expect(form.getByRole("button", { name: "Delete this horse's file and notes" })).toHaveCount(0);
  await form.getByLabel("Who or where it came from").fill("Sample county");
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(helper.page.getByRole("region", { name: "Where it stands" })).toContainText("Sample county");
  await open(owner.page, `/rescue/office/${horse}`);
  await expect(owner.page.getByText("Sample feet trimmed")).toBeVisible();
  await expect(owner.page.getByText("Written down by")).toBeVisible();
  expect((await sql<{ farm_id: string }>("select farm_id from horsegpt.safehaven_cases where id = $1", [horse]))[0].farm_id).toBe(farm);
  await open(stranger.page, `/rescue/office/${horse}`);
  await expect(stranger.page.getByText("Sample Juniper")).toHaveCount(0);
});

test("a retired horse's board comes round each month, and it can be moved on", async ({ browser }) => {
  const { page } = await landMember(browser, "saferet");
  await open(page, "/rescue/retired");
  let form = await unfold(page, "Add a retired horse");
  await form.getByLabel("Horse's name").fill("Sample Old Red");
  await form.getByLabel("Where it lives").fill("Sample Pasture");
  await form.getByLabel("Board each month").fill("250");
  await form.getByLabel("Board is due next").fill("2027-01-31");
  await form.getByRole("button", { name: "Add this horse" }).click();
  const row = page.getByRole("list", { name: "Retired horses" }).getByRole("listitem").filter({ hasText: "Sample Old Red" });
  await expect(row).toContainText("$250 a month");
  await expect(row).toContainText("Jan 31");
  await expect(page.getByText("Board for all of them each month:")).toBeVisible();
  await look(page, "safe-retired");
  await row.getByRole("button", { name: "Board is paid" }).click();
  await expect(row).toContainText("Feb 28");
  await open(page, "/rescue/retired");
  await row.getByRole("button", { name: "Board is paid" }).click();
  await expect(row).toContainText("Mar 31");
  await open(page, "/rescue/retired");
  form = await unfold(page, "Change it", row);
  await form.getByLabel("Now", { exact: true }).selectOption("passed");
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("No retired horses yet.")).toBeVisible();
  await expect(page.locator("summary", { hasText: "Horses from before (1)" })).toBeVisible();
});

test("someone finds help for a horse, and an admin keeps the list with a reason", async ({ browser }) => {
  const { page } = await landMember(browser, "safeask"), admin = await landMember(browser, "safeadm");
  await open(page, "/rescue/help");
  await expect(page.getByRole("heading", { name: "Admin: the program list" })).toHaveCount(0);
  await page.getByRole("button", { name: "Find help" }).click();
  await expect(pageAlert(page)).toContainText("Tick at least one thing");
  await page.getByRole("checkbox", { name: "Hay or feed" }).check();
  await page.getByRole("checkbox", { name: "Vet care" }).check();
  await page.getByLabel("State").selectOption("TX");
  await look(page, "safe-help-form");
  await page.getByRole("button", { name: "Find help" }).click();
  const asks = page.getByRole("region", { name: "What you asked for" });
  await expect(asks).toContainText("Habitat for Horses");
  await expect(asks).toContainText("Vet Direct Safety Net");
  await expect(asks).not.toContainText("Oregon Hay Bank");
  await look(page, "safe-help");
  const form = await unfold(page, "Change or remove this", asks);
  await form.getByLabel("How it stands").selectOption("helped");
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(asks).toContainText("Got help");
  await expect(asks).not.toContainText("Habitat for Horses");

  await sql("insert into horsegpt.admins (user_id) values ($1) on conflict do nothing", [admin.id]);
  await open(admin.page, "/rescue/help");
  const add = await unfold(admin.page, "Add a program"), name = `Sample Relief ${Date.now().toString(36)}`;
  await add.getByLabel("Name", { exact: true }).fill(name);
  await add.getByRole("checkbox", { name: "Hauling" }).check();
  await add.getByLabel("States").fill("tx, zz");
  await add.getByLabel("What it does").fill("Sample hauling help.");
  await add.getByLabel("Where we read this").fill("https://example.org/relief");
  await add.getByLabel("Why you're changing it").fill("Sample reason for the click test");
  await add.getByRole("button", { name: "Add the program" }).click();
  await expect(pageAlert(admin.page)).toContainText("two letters");
  await add.getByLabel("States").fill("tx");
  await add.getByRole("button", { name: "Add the program" }).click();
  await expect(admin.page.getByText("Saved and logged.")).toBeVisible();
  await look(admin.page, "safe-admin");
  await expect.poll(async () => (await sql("select 1 from horsegpt.audit_log where action = 'safehaven.program' and reason = 'Sample reason for the click test'")).length).toBeGreaterThan(0);
  await sql("delete from horsegpt.safehaven_programs where name = $1", [name]);
});

test("SafeHaven reads in Spanish", async ({ browser }) => {
  const { page, id } = await landMember(browser, "safees"), horse = await horseFor(id, "Canela de prueba");
  await page.context().addCookies([{ name: "hg_lang", value: "es", url: new URL(page.url()).origin }]);
  await open(page, "/rescue/office");
  await expect(page.getByRole("heading", { name: "Listo para un hogar" })).toBeVisible();
  await fits(page);
  await shot(page, "safe-office-es");
  await open(page, `/rescue/office/${horse}`);
  await expect(page.getByRole("heading", { name: "Cuidados y gastos" })).toBeVisible();
  await unfold(page, "Enviar un acuerdo de adopción");
  await fits(page);
  await shot(page, "safe-horse-es");
  await open(page, "/rescue/help");
  await expect(page.getByRole("button", { name: "Buscar ayuda" })).toBeVisible();
  await fits(page);
  await shot(page, "safe-help-es");
});

test("SafeHaven can be switched off, and the words say so", async ({ browser }) => {
  const { page } = await landMember(browser, "safeoff");
  const flag = (on: boolean) => sql("update horsegpt.feature_flags set enabled = $1 where key = 'app_safehaven'", [on]);
  try {
    await flag(false);
    await expect(async () => { await open(page, "/rescue/office"); await expect(page.getByText("SafeHaven is off right now")).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 60_000 });
  } finally { await flag(true); }
});
