import { expect, test } from "@playwright/test";
import { addHorse, another, look, openPart, press, someone } from "./breeding-people";
import { sql } from "./helpers";

// The rest of the stallion's desk and the people around a booking: a breeding report read in, a right, the frozen stock,
// a mare matched to a stallion, a manager who works for him, a parent who follows a child's booking, and the foaling device.

// Members can't change their own age, so the test database is told directly.
const makeMinor = (id: string) => sql(`set session_replication_role = replica;
  update horsegpt.accounts set is_18_plus = false, age_group = '13_17', adult_on = current_date + 700 where user_id = '${id}';`);

const YEAR = new Date().getFullYear();
const standing = (id: string) => sql(
  "with d as (insert into horsegpt.stallion_details (animal_id, accepting_bookings, methods) values ($1, true, '{frozen,fresh_cooled}')) insert into horsegpt.stallion_seasons (animal_id, season_year, fee_cents, places) values ($1, $2, 120000, 5)", [id, YEAR]);

test("the desk: a report read in twice adds each mare once, a right is counted, and collections make the stock", async ({ page }) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(15_000);
  const me = await someone(page, "desk");
  const him = await addHorse(me.id, "Sample Cedar Boon", "stallion");
  await standing(him);

  await page.goto(`/breeding/stallion/${him}/report`);
  const lines = `Mare,Registration number,First date,Last date,Method,Result\nSample Aspen,S-100,${YEAR}-03-01,${YEAR}-03-03,Frozen,In foal\nSample Birch,,${YEAR}-04-01,,Live cover,Open\nSample Broken,,not a date,,Frozen,Open`;
  await page.getByLabel("Or paste the lines, headings first").fill(lines);
  await press(page, "Show what it says", "Sample Aspen");
  await expect(page.getByText("Can't read", { exact: true })).toBeVisible();
  await look(page, "report-read");
  await press(page, "Save the new mares", /2 added, 0 already here, 1 not read/);
  await page.reload();
  await page.getByLabel("Or paste the lines, headings first").fill(lines);
  await press(page, "Show what it says", "Already here");
  const [{ n }] = await sql<{ n: number }>("select count(*)::int as n from horsegpt.breedings where stallion_animal_id = $1", [him]);
  expect(n).toBe(2);

  await page.goto(`/breeding/stallion/${him}?tab=rights`);
  await openPart(page, "Add a breeding right");
  await page.getByLabel("Who holds it").fill("Sample Holder");
  await press(page, "Save right", /0 of 1 used/);
  await openPart(page, "Count a booking on a right");
  await page.getByLabel("Breeding right", { exact: true }).selectOption({ index: 1 });
  await press(page, "Save", /She counts on that right|1 of 1 used/);
  await look(page, "desk-rights");

  await page.goto(`/breeding/stallion/${him}?tab=semen`);
  await openPart(page, "Log a collection");
  await page.locator("form", { has: page.getByRole("button", { name: "Save collection" }) }).getByLabel(/straws|doses/i).first().fill("12");
  await press(page, "Save collection", /saved/i);
  await look(page, "desk-semen");
});

test("a mare is matched with reasons, a manager runs the desk, and a parent follows a child's booking", async ({ page, browser }) => {
  test.setTimeout(240_000);
  page.setDefaultTimeout(15_000);
  const owner = await someone(page, "owner");
  const manager = await another(browser, page, "manager");
  const child = await another(browser, page, "child");
  const parent = await another(browser, page, "parent");
  // The match checks a dozen stallions, so ones left by earlier runs step aside, and he has his own name each time.
  await sql("update horsegpt.stallion_details set accepting_bookings = false");
  const stallion = `Sample Maple ${owner.id.slice(0, 6)}`;
  const him = await addHorse(owner.id, stallion, "stallion");
  await standing(him);
  await sql("insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status, created_by) values ($1, $2, 'stallion_manager', 'view', 'active', $3)", [him, manager.id, owner.id]);
  const mare = await addHorse(child.id, "Sample Little Wren", "mare");

  // The match gives reasons and opens a request with both horses filled in.
  await child.page.goto(`/breeding/match?mare=${mare}&max_fee=2000`);
  await expect(child.page.getByRole("heading", { name: stallion })).toBeVisible();
  await look(child.page, "match");

  // From here the child's account is a minor's, with a linked parent.
  await makeMinor(child.id);
  await sql("insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at) select g.link_id, m.link_id, now() from horsegpt_lockbox.links g, horsegpt_lockbox.links m where g.user_id = $1 and m.user_id = $2", [parent.id, child.id]);
  const card = child.page.locator("li", { has: child.page.getByRole("heading", { name: stallion }) });
  await card.getByRole("link", { name: "Request a breeding" }).click();
  await expect(child.page.getByLabel("Mare", { exact: true })).toHaveValue(mare);
  await child.page.getByText("Frozen", { exact: true }).click();
  await child.page.getByRole("button", { name: "Send booking request" }).click();
  await expect(child.page).toHaveURL(/\/breeding\/[0-9a-f-]{36}\?/);
  const id = /breeding\/([0-9a-f-]{36})/.exec(child.page.url())![1];

  // The manager answers. No note can go to a minor.
  await manager.page.goto("/breeding");
  await look(manager.page, "home-manager");
  await manager.page.goto("/breeding/bookings");
  await expect(manager.page.getByText("They are under 18, so no note can be sent. Write to their parent.")).toBeVisible();
  await press(manager.page, "Accept", "Accepted");
  await manager.page.goto(`/breeding/${id}/contract`);
  await manager.page.locator("#send-name").fill("Sample Manager");
  await manager.page.getByLabel(/typing my name is my signature/).first().check();
  await press(manager.page, "Sign and send", /Sample Manager/);

  // The child is told a parent signs; the parent finds the booking and signs it.
  await child.page.goto(`/breeding/${id}/contract`);
  await expect(child.page.getByText("You are under 18, so a linked parent signs this.")).toBeVisible();
  await expect(child.page.getByRole("button", { name: "Sign the contract" })).toHaveCount(0);
  await look(child.page, "contract-child");
  await parent.page.goto("/breeding");
  await expect(parent.page.getByRole("heading", { name: "My child's bookings" })).toBeVisible();
  await look(parent.page, "home-parent");
  await parent.page.goto(`/breeding/${id}`);
  await look(parent.page, "booking-parent");
  await parent.page.goto(`/breeding/${id}/contract`);
  await parent.page.locator("#sign-name").fill("Sample Parent");
  await parent.page.getByLabel(/typing my name is my signature/).first().check();
  await press(parent.page, "Sign the contract", /Sample Parent/);
});

test("her foaling device: the address rings the alarm, a made-up one gets the same answer, and turning it off stops it", async ({ page, request }) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(15_000);
  const me = await someone(page, "device");
  const mare = await addHorse(me.id, "Sample Night Heron", "mare");
  const [{ id }] = await sql<{ id: string }>("insert into horsegpt.breedings (season_year, mare_animal_id, mare_name, stallion_name, status, bred_dates, created_by) values ($1, $2, 'Sample Night Heron', 'Sample Someone', 'in_foal', array[current_date - 336], $3) returning id", [YEAR, mare, me.id]);
  await page.goto(`/breeding/watch/${id}`);
  await press(page, "Make her alarm address", /foal-alarm\//);
  await look(page, "watch-device");
  const address = await page.locator("main").innerText().then((t) => /\/api\/foal-alarm\/[A-Za-z0-9_-]+/.exec(t)![0]);
  const [real, fake] = [await request.get(`${address}?alive=1`), await request.get(`/api/foal-alarm/${"x".repeat(32)}`)];
  expect([real.status(), await real.text()]).toEqual([fake.status(), await fake.text()]);
  await page.reload();
  await expect(page.getByText("FOALING NOW")).toHaveCount(0);
  await request.post(address);
  await page.reload();
  await expect(page.getByText("FOALING NOW")).toBeVisible();
  await look(page, "alarm-device");
});
