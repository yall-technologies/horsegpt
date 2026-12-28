import { expect, test } from "@playwright/test";
import { addHorse, another, follow, look, openPart, press, someone } from "./breeding-people";
import { sql } from "./helpers";

// A breeding from the first ask to the certificate, with both people signed in: the stallion's owner and the mare's owner.
// Real saves on a throwaway database. Nothing is charged, shipped or sent outside the app.

const DAY = 86_400_000;
/** A day from today in the browser's own clock zone. */
const day = (from: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date(Date.now() + from * DAY));

test("a booking from asked to foal: season, request, answer, contract, semen, foal watch, foaling, certificate, offspring", async ({ page, browser }) => {
  test.setTimeout(300_000);
  page.setDefaultTimeout(15_000);
  const stud = await someone(page, "stud");
  const her = await another(browser, page, "mareowner");
  const mare = await addHorse(her.id, "Sample Willow Fern", "mare");
  const him = await addHorse(stud.id, "Sample Oak Reign", "stallion");
  const year = new Date().getFullYear();

  // He is set up: a season with a fee and places, and his page with a contract asked for first.
  await stud.page.goto(`/breeding/stallion/${him}`);
  await look(stud.page, "desk-empty");
  await stud.page.getByRole("link", { name: "Seasons", exact: true }).click();
  await openPart(stud.page, "Add a season");
  await stud.page.getByLabel("Season year").fill(String(year));
  await stud.page.getByLabel("Stud fee (dollars)").first().fill("1500");
  await stud.page.getByLabel("Places (blank for no limit)").fill("2");
  await stud.page.getByLabel("Live foal guarantee").first().check();
  await press(stud.page, "Save season", new RegExp(`${year}: \\$1,500 · 2 places · open`));
  await stud.page.getByLabel(/^Taking bookings/).check();
  await press(stud.page, "Save", /saved/i);
  await look(stud.page, "desk-seasons");
  await stud.page.getByRole("link", { name: "His page", exact: true }).click();
  await stud.page.getByLabel("About him").fill("Made-up words about a made-up stallion.");
  await stud.page.getByLabel("A signed contract is needed for each booking").check();
  await press(stud.page, "Save page and rules", /saved/i);
  await look(stud.page, "desk-page");

  // She finds him, reads his page and asks.
  await her.page.goto("/stallions?q=Sample+Oak+Reign");
  await look(her.page, "directory");
  await her.page.goto(`/stallions/Sample%20Oak%20Reign?id=${him}`);
  await look(her.page, "stallion-page");
  await her.page.getByRole("link", { name: "Request a breeding" }).filter({ visible: true }).first().click();
  await expect(her.page.getByLabel("Mare", { exact: true })).toHaveValue(mare);
  await expect(her.page.getByLabel("Season")).toContainText("2 places left");
  await look(her.page, "request");
  await her.page.getByText("Fresh cooled", { exact: true }).click();
  await her.page.getByRole("button", { name: "Send booking request" }).click();
  await expect(her.page).toHaveURL(/\/breeding\/[0-9a-f-]{36}\?/);
  const id = /breeding\/([0-9a-f-]{36})/.exec(her.page.url())![1];
  await look(her.page, "booking-waiting");

  // His side is told, answers, and sends the contract.
  await stud.page.goto("/breeding");
  await expect(stud.page.getByText("1 breeding request waiting for your answer")).toBeVisible();
  await look(stud.page, "home-stallion-side");
  await stud.page.goto("/breeding/bookings");
  await look(stud.page, "bookings");
  await press(stud.page, "Accept", "Accepted");
  // With contracts off in Admin he isn't offered a form that would be refused, only the paper note.
  await sql("update horsegpt.system_settings set value = 'false'::jsonb where key = 'breeding_contracts_on'");
  try {
    await stud.page.goto(`/breeding/${id}/contract`);
    await expect(stud.page.getByText("Sending a contract to sign in the app is switched off right now.")).toBeVisible();
    await expect(stud.page.getByRole("button", { name: "Sign and send" })).toHaveCount(0);
    await expect(stud.page.getByText("Signed on paper already")).toBeVisible();
    await look(stud.page, "contract-switched-off");
  } finally { await sql("update horsegpt.system_settings set value = 'true'::jsonb where key = 'breeding_contracts_on'"); }
  await stud.page.goto(`/breeding/${id}/contract`);
  await look(stud.page, "contract-send");
  await stud.page.locator("#send-name").fill("Sample Stallion Owner");
  await stud.page.getByLabel(/typing my name is my signature/).first().check();
  await press(stud.page, "Sign and send", /Sample Stallion Owner/);

  // She signs, then orders semen; before the contract that is refused.
  await her.page.goto("/breeding");
  await expect(her.page.getByText("Contract to sign for Sample Willow Fern")).toBeVisible();
  await look(her.page, "home-mare-side");
  await her.page.goto(`/breeding/${id}/contract`);
  await look(her.page, "contract-to-sign");
  await her.page.locator("#sign-name").fill("Sample Mare Owner");
  await her.page.getByLabel(/typing my name is my signature/).first().check();
  await press(her.page, "Sign the contract", /Sample Mare Owner/);
  await look(her.page, "contract-signed");
  await her.page.goto(`/breeding/${id}`);
  await openPart(her.page, "Order semen");
  await her.page.getByLabel("Day you need it").fill(day(2));
  await her.page.getByLabel("Ship to (name)").fill("Sample Clinic");
  await her.page.getByLabel("Full address").fill("1 Made Up Road, Sampleton");
  await press(her.page, "Send the order", /sent/i);
  await stud.page.goto("/breeding/orders");
  await look(stud.page, "orders-asked");
  await press(stud.page, "Accept", /Accepted/);
  await openPart(stud.page, "Mark it shipped");
  await stud.page.getByLabel("Courier").fill("Sample Air");
  await press(stud.page, "Mark it shipped", /Sample Air/);
  await her.page.goto("/breeding/orders");
  await press(her.page, "It arrived", /Arrived/);
  await look(her.page, "orders-arrived");

  // She is bred. The dates are moved back so the foal is due.
  await her.page.goto(`/breeding/${id}`);
  await her.page.getByLabel("Bred on").first().fill(day(0));
  await press(her.page, "Save breeding date", /days to go/);
  await look(her.page, "booking-bred");
  await sql("update horsegpt.breedings set status = 'in_foal', bred_dates = array[current_date - 338] where id = $1", [id]);

  // Her watch: a helper added by name, an alarm, and the device's own address.
  const helper = await another(browser, page, "helper");
  await follow(her.id, helper.id);
  await sql("select set_config('request.jwt.claims', $1, false), horsegpt.foal_watch_add($2, $3)", [JSON.stringify({ sub: her.id, role: "authenticated" }), id, helper.id]);
  await her.page.goto(`/breeding/watch/${id}`);
  await expect(her.page.getByText("Phone alerts and texts are off, so keep this page open.")).toBeVisible();
  await look(her.page, "watch");
  await helper.page.goto(`/breeding/watch/${id}`);
  await press(helper.page, "She's foaling: tell everyone", "Tell everyone on her watch now?");
  await helper.page.getByLabel("Note for them (optional)").fill("Water broke");
  await press(helper.page, "Yes, tell everyone", "FOALING NOW");
  await her.page.reload();
  await expect(her.page.getByText("Water broke")).toBeVisible();
  await look(her.page, "alarm");
  await press(her.page, "I'm on it", /is on it/);
  await press(her.page, "She foaled", /She foaled|foaled/);

  // The foal gets a page with both parents on it.
  await her.page.goto(`/breeding/${id}`);
  await openPart(her.page, "Record foaling");
  await her.page.getByLabel("Filly or colt").selectOption("filly");
  await her.page.getByLabel("Color (optional)").fill("Bay");
  await her.page.getByLabel("Foal's name (optional)").fill("Sample New Fern");
  await press(her.page, "Save foaling", /Welcome, Sample New Fern!/);
  await look(her.page, "booking-foaled");

  // The fee is marked paid by his side, the certificate is signed, and the foal is on his page.
  await stud.page.goto(`/breeding/${id}`);
  await openPart(stud.page, "Contract and stud fee");
  await stud.page.getByLabel("Amount paid").fill("1500");
  await press(stud.page, "Record payment", /\$1,500 of \$1,500 paid/);
  await stud.page.goto(`/breeding/${id}/papers`);
  await stud.page.locator("#cert-name").fill("Sample Stallion Owner");
  await stud.page.getByLabel(/typing my name is my signature/).first().check();
  await press(stud.page, "Sign the certificate", "Signed for the stallion");
  await her.page.goto(`/breeding/${id}/papers`);
  await look(her.page, "papers-signed");
  await stud.page.goto(`/horses/a-${him}/offspring`);
  await expect(stud.page.getByText("Sample New Fern").first()).toBeVisible();
  await look(stud.page, "offspring");
  await stud.page.goto(`/breeding/stallion/${him}/report`);
  await look(stud.page, "report");
  const [row] = await sql<{ sires: number; paid: string }>(
    `select (select count(*)::int from horsegpt.animal_parentage p join horsegpt.breedings b on b.foal_animal_id = p.animal_id where b.id = $1) as sires, (select fee_paid_cents from horsegpt.breedings where id = $1) as paid`, [id]);
  expect([row.sires, Number(row.paid)]).toEqual([2, 150_000]);
});
