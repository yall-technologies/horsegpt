import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { checkA11y, pageAlert, sql } from "./helpers";
import { dayFrom, farmFor, fits, landMember, open, removeTwice, shot, unfold } from "./land-helpers";

// AcreBook from an empty start: draw land, lease it, take rent, keep tax dates, work out a price, keep photos, and share it with a farm's helper.
test.setTimeout(240_000);
const SQUARE = { corners: [[-97.8, 32.75], [-97.79, 32.75], [-97.79, 32.76], [-97.8, 32.76]] };
const SHOT = { corners: [[-97.798, 32.758], [-97.792, 32.758], [-97.792, 32.752], [-97.798, 32.752]] };
const DOT = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const post = (v: unknown) => [(el: Element, x: string) => { (el as HTMLInputElement).value = x; }, JSON.stringify(v)] as const;

test("land is drawn, leased, paid for, dated and priced, and all of it can be taken away", async ({ browser }) => {
  const { page, id: me } = await landMember(browser, "acre");
  await open(page, "/acres");
  await expect(page.getByRole("heading", { name: "No land yet" })).toBeVisible();
  await shot(page, "acre-empty");
  await page.getByRole("link", { name: "Add your first land" }).click();
  await expect(page.getByRole("heading", { name: "Add land" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Name").fill("Sample Home Place");
  await page.getByLabel("Used for").selectOption("pasture");
  let form = await unfold(page, "County records");
  await form.getByLabel("County", { exact: true }).fill("Sample");
  await form.getByLabel("State").fill("tx");
  await form.getByLabel("Owner on record").fill("Sample Owner");
  await form.getByLabel("Link to the record").fill("https://example.com/record");
  // Folding the box again keeps what was typed.
  await form.locator("summary").click();
  await form.locator("summary").click();
  await expect(form.getByLabel("County", { exact: true })).toHaveValue("Sample");
  await checkA11y(page, "acre-new");
  await fits(page);
  await shot(page, "acre-new");
  await page.locator("input[name=map_json]").evaluate(...post(SQUARE));
  await page.getByRole("button", { name: "Save land" }).click();
  await expect(page.getByRole("heading", { name: "Sample Home Place", level: 1 })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Pasture · 2\d\d acres/)).toBeVisible();
  await expect(page.getByText("Sample County · TX")).toBeVisible();
  await page.waitForLoadState("networkidle");

  // Rent it by the acre, every month: the dates are written, one is paid, and marking it wrong can be undone.
  form = await unfold(page, "Add a lease");
  await form.getByLabel("Person or business").fill("Sample Renter");
  await form.getByLabel("Starts").fill(dayFrom(-3));
  await form.getByLabel("Ends").fill(dayFrom(-10));
  await form.getByLabel("Rent in dollars").fill("15");
  await form.getByLabel("Paid", { exact: true }).selectOption("month");
  await form.getByLabel("That price is").selectOption("acre");
  await form.getByRole("button", { name: "Save lease" }).click();
  await expect(pageAlert(page)).toContainText("can't end before it starts");
  await form.getByLabel("Ends").fill(dayFrom(700));
  await form.getByRole("button", { name: "Save lease" }).click();
  await expect(pageAlert(page)).toContainText("Type how many acres are rented.");
  await form.getByLabel("How many acres or head").fill("40");
  await form.getByRole("button", { name: "Save lease" }).click();
  await expect(page.getByText("its rent dates are in the list and in Today")).toBeVisible();
  const lease = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Rented to Sample Renter" }) });
  await expect(lease).toContainText("$600 · every month · $15 for each acre");
  await expect(lease).toContainText("1 payment is late, $600.");
  await expect(lease).toContainText("Think about renewing by");
  form = await unfold(page, "Mark paid", lease.getByRole("listitem").first());
  await expect(form.getByText("Put it in Money")).toHaveCount(0);
  await form.getByLabel("Dollars paid").fill("550");
  await form.getByLabel("Note").fill("Check 101");
  await form.getByRole("button", { name: "Mark paid" }).click();
  await expect(lease).toContainText("$550 came in this year.");
  await expect(lease).not.toContainText("late");
  form = await unfold(page, "Paid rent (1)", lease);
  await expect(form).toContainText("$50 short");
  await removeTwice(page, "Not paid after all", "Tap again to mark it unpaid", form);
  await expect(lease).toContainText("1 payment is late");

  // Land rented from someone: what is paid goes in Money.
  await page.locator("summary", { hasText: "Add a lease" }).click();
  form = await unfold(page, "Add a lease");
  await form.getByLabel("Which way").selectOption("in");
  await form.getByLabel("Person or business").fill("Sample Landlord");
  await form.getByLabel("Starts").fill(dayFrom(0));
  await form.getByLabel("Rent in dollars").fill("1,200");
  await form.getByRole("button", { name: "Save lease" }).click();
  const owed = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Rented from Sample Landlord" }) });
  await expect(owed).toContainText("$1,200 · every year");
  form = await unfold(page, "Mark paid", owed.getByRole("listitem").first());
  await form.getByRole("button", { name: "Mark paid" }).click();
  await expect(owed).toContainText("$1,200 paid out this year.");
  const spent = await sql<{ amount_cents: string }>("select amount_cents from horsegpt.expenses where created_by = $1", [me]);
  expect(spent.map((x) => Number(x.amount_cents))).toEqual([120000]);

  // A yearly tax date: done once, it comes back next year.
  form = await unfold(page, "Add a date");
  await form.getByLabel("Due").fill(dayFrom(5));
  await form.getByLabel("Amount in dollars").fill("840.50");
  await form.getByRole("button", { name: "Save date" }).click();
  const tax = page.getByRole("listitem").filter({ hasText: "Property tax, $840.50" });
  await expect(tax).toContainText("In 5 days");
  await open(page, "/acres");
  await expect(page.getByRole("region", { name: "Map of your land" })).toBeVisible();
  await expect(page.getByText("Property tax, $840.50")).toBeVisible();
  await checkA11y(page, "acre-home");
  await fits(page);
  await shot(page, "acre-home");
  await page.getByRole("listitem").getByRole("link", { name: "Sample Home Place" }).first().click();
  await expect(page.getByRole("heading", { name: "Sample Home Place", level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await tax.getByRole("button", { name: "It's taken care of" }).click();
  await expect(tax).toContainText("Last done");

  // Three sales make a price an acre; two don't.
  for (const [i, price] of [[1, "100,000"], [2, "300,000"], [3, "200,000"]] as const) {
    if (i > 1) await page.locator("summary", { hasText: "Add a sale or value" }).click();
    form = await unfold(page, "Add a sale or value");
    await form.getByLabel("What it is").fill(`Sample sale ${i}`);
    await form.getByLabel("Price or value in dollars").fill(price);
    await form.getByLabel("Acres in it").fill("10");
    await form.getByLabel("Day").fill(dayFrom(-30 * i));
    await form.getByRole("button", { name: "Save value" }).click();
    await expect(page.getByText(`Sample sale ${i}, $${price}`)).toBeVisible();
    await expect(page.getByText(/You have \d\./)).toHaveCount(i < 3 ? 1 : 0);
  }
  await expect(page.getByText("$20,000 an acre, the middle of 3 sales nearby you added. They ran from $10,000 to $30,000.")).toBeVisible();
  await checkA11y(page, "acre-land");
  await fits(page);
  await shot(page, "acre-land");

  await page.waitForLoadState("networkidle");
  form = await unfold(page, "Change this land");
  await form.getByLabel("Name").fill("Sample Home Forty");
  await form.getByRole("button", { name: "Save land" }).click();
  await expect(page.getByRole("heading", { name: "Sample Home Forty", level: 1 })).toBeVisible();
  await removeTwice(page, "Delete this land and everything saved with it", "Tap again to delete it all");
  await expect(page.getByRole("heading", { name: "No land yet" })).toBeVisible({ timeout: 30_000 });
  expect(await sql("select 1 from horsegpt.calendar_events where created_by = $1 and source_table like 'acrebook%' and status = 'open'", [me])).toHaveLength(0);
});

test("a photo is kept and laid on the map, a hay field is put on the land, and the measure page adds up", async ({ browser }) => {
  const { page, id: me } = await landMember(browser, "acrephoto");
  const [{ id }] = await sql<{ id: string }>("insert into horsegpt.acrebook_parcels (owner_id, parcel_label, kind, acres, map_json) values ($1, 'Sample Creek', 'ranch', 200, $2) returning id", [me, JSON.stringify(SQUARE)]);
  await open(page, `/acres/${id}`);
  const form = await unfold(page, "Add a photo or paper");
  await form.getByLabel("Photo or paper").setInputFiles({ name: "sample-drone.png", mimeType: "image/png", buffer: DOT });
  await form.getByLabel("What it shows").fill("Sample from above");
  const lay = await unfold(page, "Lay it on the map", form);
  await expect(lay.getByRole("application", { name: "Map to lay the photo on" }).locator("canvas")).toBeVisible({ timeout: 30_000 });
  await lay.locator("input[name=corners]").evaluate(...post({ corners: SHOT.corners.slice(0, 3) }));
  await form.getByRole("button", { name: "Save photo" }).click();
  await expect(pageAlert(page)).toContainText("tap exactly four corners");
  await lay.locator("input[name=corners]").evaluate(...post(SHOT));
  await form.getByRole("button", { name: "Save photo" }).click();
  const photo = page.getByRole("listitem").filter({ hasText: "Sample from above" });
  await expect(photo).toContainText("On the map");
  await expect.poll(() => photo.locator("img").evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await page.waitForLoadState("networkidle");
  await checkA11y(page, "acre-photo");
  await fits(page);
  await shot(page, "acre-photo");
  const [kept] = await sql<{ file_path: string }>("select file_path from horsegpt.acrebook_photos where parcel_id = $1", [id]);
  expect(kept!.file_path.startsWith(`${me}/land/`)).toBe(true);
  await removeTwice(page, "Remove", "Tap again to remove", photo);
  await expect(photo).toHaveCount(0);

  await open(page, "/hay/fields/new");
  await page.getByLabel("Name").fill("Sample Creek Meadow");
  await page.getByLabel("Which land it is on").selectOption({ label: "Sample Creek" });
  await page.getByRole("button", { name: "Save field" }).click();
  await expect(page.getByRole("heading", { name: "Sample Creek Meadow", level: 1 })).toBeVisible({ timeout: 30_000 });
  await open(page, `/acres/${id}`);
  await expect(page.getByRole("link", { name: "Sample Creek Meadow" })).toBeVisible();

  await open(page, "/acres/measure");
  const map = page.getByRole("application", { name: "Map to measure a fence on" }).locator("canvas");
  await expect(map).toBeVisible({ timeout: 30_000 });
  const box = (await map.boundingBox())!;
  for (const x of [0.3, 0.6]) await map.click({ position: { x: box.width * x, y: box.height * 0.5 } });
  await expect(page.getByText(/^[\d,]+ feet\.$/)).toBeVisible();
  await checkA11y(page, "acre-measure");
  await fits(page);
  await shot(page, "acre-measure");

  // The same screens in Spanish.
  await page.context().addCookies([{ name: "hg_lang", value: "es", url: new URL(page.url()).origin }]);
  await open(page, `/acres/${id}`);
  for (const words of ["Rentas y pagos", "Impuestos y otras fechas", "Cuánto vale", "Fotos y documentos"]) await expect(page.getByRole("heading", { name: words })).toBeVisible();
  await expect(page.locator("summary", { hasText: "Cambiar este terreno" })).toBeVisible();
  await shot(page, "acre-es");
  await open(page, "/hay");
  await expect(page.getByRole("heading", { name: "Heno disponible" })).toBeVisible();
});

test("an iPhone photo is kept as a JPG every browser can show, without the place it was taken", async ({ browser }) => {
  const { page, id: me } = await landMember(browser, "acreheic");
  const [{ id }] = await sql<{ id: string }>("insert into horsegpt.acrebook_parcels (owner_id, parcel_label, kind) values ($1, 'Sample Phone Land', 'ranch') returning id", [me]);
  await open(page, `/acres/${id}`);
  const form = await unfold(page, "Add a photo or paper");
  await form.getByLabel("Photo or paper").setInputFiles({ name: "IMG_0001.heic", mimeType: "image/heic", buffer: await readFile("tests/fixtures/iphone-photo.heic") });
  await form.getByLabel("What it shows").fill("Sample from my phone");
  await form.getByRole("button", { name: "Save photo" }).click();
  const img = page.getByRole("listitem").filter({ hasText: "Sample from my phone" }).locator("img");
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(64);
  const [kept] = await sql<{ file_path: string }>("select file_path from horsegpt.acrebook_photos where parcel_id = $1", [id]);
  expect(kept!.file_path).toMatch(/IMG_0001\.jpg$/);
  const bytes = Buffer.from(await (await page.request.get((await img.getAttribute("src"))!)).body());
  expect(bytes.subarray(0, 2).toString("hex")).toBe("ffd8");
  expect(bytes.includes("Exif")).toBe(false);
});

test("a farm's helper sees the land and not its money, and a stranger sees nothing", async ({ browser }) => {
  const owner = await landMember(browser, "acreowner"), hand = await landMember(browser, "acrehand"), other = await landMember(browser, "acreother");
  const farm = await farmFor(owner.id, hand.id, { edit: false, money: false });
  const [{ id }] = await sql<{ id: string }>("insert into horsegpt.acrebook_parcels (owner_id, parcel_label, kind, farm_id) values ($1, 'Sample Shared Land', 'ranch', $2) returning id", [owner.id, farm]);
  await sql("insert into horsegpt.acrebook_leases (owner_id, parcel_id, other_name, starts_on, rent_cents) values ($1, $2, 'Sample Private Renter', current_date, 100)", [owner.id, id]);
  await sql("insert into horsegpt.acrebook_dates (owner_id, parcel_id, title, due_on) values ($1, $2, 'Sample permit', current_date + 3)", [owner.id, id]);
  await open(hand.page, `/acres/${id}`);
  await expect(hand.page.getByRole("heading", { name: "Sample Shared Land", level: 1 })).toBeVisible();
  await expect(hand.page.getByText("Sample permit")).toBeVisible();
  await expect(hand.page.getByText("You can look at this land but not change it.")).toBeVisible();
  for (const gone of ["Sample Private Renter", "Leases and rent", "What it's worth", "Add a date", "Add a photo or paper"]) await expect(hand.page.getByText(gone)).toHaveCount(0);
  await sql("update horsegpt.barn_members set can_edit = true where user_id = $1", [hand.id]);
  await open(hand.page, `/acres/${id}`);
  const form = await unfold(hand.page, "Add a date");
  await expect(form.getByLabel("Amount in dollars")).toHaveCount(0);
  await form.getByLabel("Title").fill("Sample well permit");
  await form.getByLabel("Due").fill(dayFrom(9));
  await form.getByRole("button", { name: "Save date" }).click();
  await expect(hand.page.getByText("Sample well permit")).toBeVisible();
  await expect(hand.page.getByText("Leases and rent")).toHaveCount(0);
  await open(other.page, `/acres/${id}`);
  await expect(other.page.getByRole("heading", { name: "Sample Shared Land" })).toHaveCount(0);
});

test("AcreBook can be switched off, and the words say so", async ({ browser }) => {
  const { page } = await landMember(browser, "acreoff");
  const flag = (on: boolean) => sql("update horsegpt.feature_flags set enabled = $1 where key = 'app_acrebook'", [on]);
  try {
    await flag(false);
    await expect(async () => { await open(page, "/acres"); await expect(page.getByRole("heading", { name: "AcreBook is off right now" })).toBeVisible({ timeout: 2_000 }); }).toPass({ timeout: 90_000 });
  } finally { await flag(true); }
});
