import { test, expect, type Page } from "@playwright/test";
import { signUpMember, sql } from "./helpers";
import { addHorse, checkA11y, inDays, makeAdmin, noSideScroll, shot } from "./wave6-travel-helpers";
import { MOCK, makeTrip, ownPoint } from "./travel-review-helpers";
// What a hauler reads before leaving: outbreak rules and honest papers, the forecast for the day itself, and every way the warnings can come back.

test.describe.configure({ mode: "serial" });
test.afterEach(async ({ request }) => { await request.get(`${MOCK}/__weather?mode=normal`); });

async function addPaper(page: Page, kind: string, date: string) {
  const form = page.locator("details", { has: page.locator("summary", { hasText: "Add a Coggins or health certificate date" }) });
  if (!(await form.getByLabel("Date done").isVisible())) await form.locator("summary").click();
  await form.getByLabel(/^Paper for/).selectOption(kind);
  await form.getByLabel("Date done").fill(date);
  await form.getByRole("button", { name: "Save date" }).click();
}

test("Texas to Idaho: the outbreak rule, 5 days and no green tick; a paper dated after leaving is refused", async ({ page }, info) => {
  const email = await signUpMember(page, "outbreak");
  const horse = await addHorse(email, "Sample Comet", "Comet");
  const trip = await makeTrip(email, "Sample Idaho run", { leave_on: inDays(1), from_state: "TX", to_states: ["ID"], animal_ids: [horse] });
  await page.goto(`/travel/trips/${trip}`);
  const papers = page.getByRole("region", { name: "Papers needed" });
  const notice = papers.getByRole("region", { name: "Outbreak rules for this trip" });
  await expect(notice.getByText(/New World screwworm has been found in Texas\./)).toBeVisible();
  await expect(notice.getByRole("heading", { name: /^Into Idaho from/ })).toBeVisible();
  await expect(notice.getByRole("link", { name: /agri\.idaho|Idaho/i }).first()).toHaveAttribute("href", /^https:\/\//);
  await expect(notice.getByRole("heading", { name: "Inside Texas, or into it from Arizona, New Mexico" })).toBeVisible();
  await expect(papers.getByText(/Health certificate: within 5 days \(Idaho\)/)).toBeVisible();
  await addPaper(page, "health_certificate", inDays(-2));
  await addPaper(page, "coggins", inDays(-30));
  const lines = papers.getByRole("listitem");
  await expect(lines.filter({ hasText: /^Health certificate/ }).getByText(/Outbreak rules apply, so call first/)).toBeVisible();
  await expect(lines.filter({ hasText: /^Coggins/ }).getByText(/Outbreak rules apply, so call first/)).toBeVisible();
  await noSideScroll(page);
  await checkA11y(page, "papers-outbreak");
  await shot(page, info, "papers-outbreak");
  // The trip turns out to have left before the certificate was written.
  await sql("update horsegpt.trips set leave_on = $2 where id = $1", [trip, inDays(-4)]);
  await page.reload();
  await expect(lines.filter({ hasText: /^Health certificate/ }).getByText(/after the day you leave/)).toBeVisible();
  // A certificate older than Idaho's 5 days, fine under the usual 30.
  await sql("update horsegpt.trips set leave_on = $2 where id = $1", [trip, inDays(6)]);
  await page.reload();
  await expect(lines.filter({ hasText: /^Health certificate/ }).getByText(/older than 5 days/)).toBeVisible();
});

test("a state whose page gives no number: the usual one is called the usual one", async ({ page }, info) => {
  const email = await signUpMember(page, "usual");
  const horse = await addHorse(email, "Sample Comet", "Comet");
  const trip = await makeTrip(email, "Sample Missouri run", { leave_on: inDays(1), from_state: "CO", to_states: ["MO"], animal_ids: [horse] });
  await page.goto(`/travel/trips/${trip}`);
  const papers = page.getByRole("region", { name: "Papers needed" });
  await expect(papers.getByText(/Health certificate: within 30 days \(Colorado\)\. Missouri gives no number we could find, so we use the usual 30 days there\. Ask before you go\./)).toBeVisible();
  await expect(papers.getByText(/30 days \([^)]*Missouri/)).toHaveCount(0);
  await expect(papers.getByRole("region", { name: "Outbreak rules for this trip" })).toHaveCount(0);
  await addPaper(page, "health_certificate", inDays(-2));
  await expect(papers.getByText(/, inside the usual 30 days/)).toBeVisible();
  await checkA11y(page, "papers-usual");
  await shot(page, info, "papers-usual");
});

test("staff add an outbreak rule, correct it and switch it off; a member reads it and can't change it", async ({ page }, info) => {
  const email = await signUpMember(page, "orders");
  await page.goto("/travel/entry-rules");
  const rules = page.getByRole("region", { name: "Outbreak rules" });
  const idaho = rules.locator("details", { has: page.locator("summary", { hasText: /^Into Idaho from/ }) });
  await idaho.locator("summary").click();
  await expect(idaho.getByText(/within 5 days before the move/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Save order/ })).toHaveCount(0);
  await makeAdmin(email);
  await page.reload();
  const disease = `Sample fever ${Math.floor(Math.random() * 1e6)}`;
  try {
    const add = page.locator("form").filter({ has: page.getByLabel("State with the order") });
    await add.getByLabel("State with the order").selectOption("RI");
    await add.getByLabel("Disease").fill(disease);
    await add.getByLabel(/Horses coming from/).fill("ZZ");
    await add.getByLabel("The rule in plain words").fill(`${disease}: call before you load.`);
    await add.getByLabel("Name of the official page").fill("Sample state page");
    await add.getByLabel("Address of the official page").fill("https://example.test/order");
    await add.getByRole("button", { name: "Save order, checked today" }).click();
    await expect(add.getByText(/two-letter codes, like/)).toBeVisible();
    await add.getByLabel(/Horses coming from/).fill("VT, NH");
    await add.getByRole("button", { name: "Save order, checked today" }).click();
    const card = rules.locator("details").filter({ hasText: disease });
    await expect(card.locator("summary")).toHaveText(/Into Rhode Island from (New Hampshire, Vermont|Vermont, New Hampshire)/);
    await card.locator("summary").click();
    await card.getByLabel(/Certificate good for, in days/).fill("4");
    await card.getByRole("button", { name: "Save order, checked today" }).click();
    await expect(card.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
    await noSideScroll(page);
    await checkA11y(page, "outbreak-rule-staff");
    await shot(page, info, "outbreak-rules-staff");
    await card.getByLabel("This order is in effect").uncheck();
    await card.getByRole("button", { name: "Save order, checked today" }).click();
    await expect(card.locator("summary")).toContainText("(switched off)");
    expect(await sql("select certificate_days, active from horsegpt.horse_outbreak_orders where disease = $1", [disease])).toEqual([{ certificate_days: 4, active: false }]);
    // Off means gone for members.
    await sql("delete from horsegpt.admins where user_id = (select id from auth.users where email = $1)", [email]);
    await page.reload();
    await expect(rules.locator("details").filter({ hasText: disease })).toHaveCount(0);
  } finally { await sql("delete from horsegpt.horse_outbreak_orders where disease = $1", [disease]); }
});

test("leaving today: the forecast for today, and a heat warning that counts the humidity", async ({ page, request }, info) => {
  const email = await signUpMember(page, "humid");
  const p = ownPoint();
  await request.get(`${MOCK}/__weather?mode=humid`);
  const trip = await makeTrip(email, "Sample muggy haul", { from_place: "Sample Town", from_lat: p.lat, from_lng: p.lng, from_state: "TX" });
  await page.goto(`/travel/trips/${trip}`);
  const drive = page.getByRole("region", { name: "The drive" });
  await expect(drive.getByText(/Partly Sunny, high 88°F/)).toBeVisible();
  await expect(drive.getByText("No forecast for that day yet.")).toHaveCount(0);
  await expect(drive.getByText(/Hot: feels like up to 9\d°F with the humidity\. Haul early or late/)).toBeVisible();
  await checkA11y(page, "trip-today");
  await shot(page, info, "trip-today-humid");
});

test("more warnings than fit, a warning cut short, an answer that can't be read, and warnings with no forecast each say so", async ({ page, request }, info) => {
  const email = await signUpMember(page, "warnings");
  const see = async (mode: string) => {
    const p = ownPoint();
    await sql("delete from horsegpt.weather_places where owner_id = (select id from auth.users where email = $1)", [email]);
    await sql("insert into horsegpt.weather_places (owner_id, label, lat, lng) select id, 'Back pasture', $2, $3 from auth.users where email = $1", [email, p.lat, p.lng]);
    await request.get(`${MOCK}/__weather?mode=${mode}`);
    await page.goto("/weather");
  };
  const list = page.getByRole("list", { name: "Official weather warnings" });
  await see("manywarnings");
  await expect(list.getByRole("listitem")).toHaveCount(5);
  await expect(list.getByText("Tornado Warning", { exact: true })).toBeVisible();
  await expect(list.getByText(/This warning is longer than we show/)).toHaveCount(1);
  await expect(page.getByText(/More warnings are in effect here than these.*\(\+2\)/)).toBeVisible();
  await noSideScroll(page);
  await checkA11y(page, "warnings-many");
  await shot(page, info, "warnings-many");
  await see("badwarnings");
  await expect(page.getByText(/We couldn.t check for official weather warnings just now/)).toBeVisible();
  await expect(list).toHaveCount(0);
  await shot(page, info, "warnings-unread");
  await see("forecastdown");
  await expect(list.getByText("Severe Thunderstorm Warning", { exact: true })).toBeVisible();
  await expect(page.getByText(/didn.t (answer|load)|can.t (reach|get)|isn.t answering/i).first()).toBeVisible();
  await checkA11y(page, "warnings-no-forecast");
  await shot(page, info, "warnings-no-forecast");
});
