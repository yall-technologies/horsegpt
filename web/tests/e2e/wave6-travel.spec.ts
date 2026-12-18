import { test, expect, type Page, type TestInfo } from "@playwright/test";
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { signUpMember, sql } from "./helpers";
// Days in the test barn's time zone (Chicago), not UTC: evening runs were a day ahead.
const chicagoYmd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

// Same rules as helpers.checkA11y, but leaves out the app shell's chat-history list: its scroll box has a
// known shell issue (scrollable-region-focusable, on every signed-in page including /care), reported to job F.
async function checkA11y(page: Page, label: string) {
  await expect(page).toHaveTitle(/\S/);
  // Let hover and color transitions settle so contrast is measured on the resting colors.
  await page.mouse.move(0, 0);
  await page.waitForTimeout(250);
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .exclude(".overflow-y-auto:has(> nav[aria-label='Your chats'])").analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.help} ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

// Wave 6 travel and connections: trips and checklists, hauling board, overnight stops, roadside help,
// GPX / CSV imports, barn cameras and the calendar link. Real rows in the local database.

const PROOF = process.env.PROOF_DIR ?? "test-results/proof/wave6/travel"; // CI runners have no /home/claude
async function shot(page: Page, info: TestInfo, name: string) {
  // The app shell scrolls inside <main>; let it grow for the full-page picture, then put it back.
  await page.addStyleTag({ content: ".h-dvh{height:auto!important;overflow:visible!important} #main{overflow:visible!important}", });
  await page.screenshot({ path: `${PROOF}/${name}-${info.project.name}.png`, fullPage: true });
  await page.evaluate(() => document.head.lastElementChild?.remove());
}
async function userId(email: string) {
  const [u] = await sql<{ id: string }>("select id from auth.users where email = $1", [email]);
  return u.id;
}
async function addHorse(email: string, name: string, barnName: string | null = null) {
  const uid = await userId(email);
  const [h] = await sql<{ id: string }>("insert into horsegpt.animals (owner_id, name, barn_name, breed, sex) values ($1, $2, $3, 'Quarter Horse', 'gelding') returning id", [uid, name, barnName]);
  return h.id;
}
const inDays = (n: number) => chicagoYmd(new Date(Date.now() + n * 86_400_000));
async function noSideScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
}

test("plan a trip with a horse, check papers, tick the checklist, put it on the calendar", async ({ page }, info) => {
  const email = await signUpMember(page, "trip");
  const horse = await addHorse(email, "Smart Little Dash", "Dash");
  // A Coggins 14 months old: the papers check must warn.
  const old = new Date(); old.setMonth(old.getMonth() - 14);
  await sql("insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, title, created_by) values ($1, 'travel', 'coggins', $2, 'Coggins test', $3)",
    [horse, old.toISOString().slice(0, 10), await userId(email)]);

  await page.goto("/travel");
  await expect(page.getByRole("heading", { name: "No trips coming up" })).toBeVisible();
  await checkA11y(page, "travel-empty");
  await page.getByRole("link", { name: "Plan a trip" }).first().click();
  await expect(page.getByRole("heading", { name: "Plan a trip" })).toBeVisible();
  await checkA11y(page, "trip-new");
  await page.getByLabel("Trip name").fill("Fort Worth futurity");
  await page.getByLabel("Leave on").fill(inDays(10));
  await page.getByLabel("Home on (optional)").fill(inDays(14));
  await page.getByLabel("Leaving from (state)").selectOption("CO");
  await page.getByLabel("State 1").selectOption("NM");
  await page.getByRole("button", { name: "Add another state" }).click();
  await page.getByLabel("State 2").selectOption("TX");
  await page.getByLabel("Where you're going (optional)").fill("Will Rogers Coliseum");
  await page.getByLabel("Dash").check();
  await page.getByLabel("Trailer (optional)").selectOption("new");
  await page.getByLabel("New trailer name").fill("3-horse slant");
  await page.getByRole("button", { name: "Save trip" }).click();

  await expect(page.getByRole("heading", { name: "Fort Worth futurity" })).toBeVisible();
  await expect(page.getByText("Trip saved.")).toBeVisible();
  await expect(page.getByText("3-horse slant")).toBeVisible();
  await expect(page.getByText(/Older than 12 months/)).toBeVisible();
  await expect(page.getByRole("link", { name: /USDA APHIS/ })).toHaveAttribute("href", /aphis\.usda\.gov/);
  await checkA11y(page, "trip");
  await noSideScroll(page);

  // Tick two items, add one, remove one; it survives a reload.
  const first = page.getByRole("checkbox", { name: /Water from home/ });
  await first.click();
  await expect(first).toHaveAttribute("aria-checked", "true");
  await page.getByRole("checkbox", { name: /Hay and feed/ }).click();
  await page.getByLabel("Add to the list").fill("Extra hay net");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Extra hay net" })).toBeVisible();
  await page.getByRole("button", { name: "Remove Fly spray and sunscreen" }).click();
  await expect(page.getByRole("checkbox", { name: /Fly spray/ })).toHaveCount(0);
  await expect(page.getByText(/2\s+of 16 packed/)).toBeVisible();
  await expect(page.getByText("All changes saved")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("checkbox", { name: /Water from home/ })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("checkbox", { name: "Extra hay net" })).toHaveAttribute("aria-checked", "false");
  await expect(page.getByRole("checkbox", { name: /Fly spray/ })).toHaveCount(0);

  // Add a fresh Coggins from the trip: the warning goes away.
  await page.getByText("Add a Coggins or health certificate date").click();
  await page.getByLabel("Paper for Dash").selectOption("coggins");
  await page.getByLabel("Date done").fill(inDays(-20));
  await page.getByRole("button", { name: "Save date" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved: Coggins test" })).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Older than 12 months/)).toHaveCount(0);

  await page.getByRole("button", { name: "Put leave day on my calendar" }).click();
  await expect(page.getByText(/On your calendar: leave for Fort Worth futurity/)).toBeVisible();
  const ev = await sql<{ n: string }>("select count(*) n from horsegpt.calendar_events e join horsegpt.trips t on t.id = e.trip_id where t.title = 'Fort Worth futurity' and e.created_by = $1", [await userId(email)]);
  expect(Number(ev[0].n)).toBe(1);
  await shot(page, info, "trip");

  await page.goto("/travel");
  await expect(page.getByRole("link", { name: /Fort Worth futurity/ })).toBeVisible();
  await checkA11y(page, "travel");
  await shot(page, info, "travel-hub");
});

test("post on the hauling board, a second member sees it and asks for a quote, then it's closed", async ({ page, browser }, info) => {
  const a = await signUpMember(page, "hauler");
  const town = `Amarillo ${Math.floor(Math.random() * 1e6)}`;
  await page.goto("/travel/haul");
  await checkA11y(page, "haul-empty");
  await page.getByLabel("I have room").check();
  await page.getByLabel("From town (optional)").fill(town);
  await page.getByLabel("From state").selectOption("TX");
  await page.getByLabel("To town (optional)").fill("Scottsdale");
  await page.getByLabel("To state").selectOption("AZ");
  await page.getByLabel("Leaving on").fill(inDays(5));
  await page.getByLabel("Spaces open (optional)").fill("2");
  await page.getByLabel("Notes (optional)").fill("4-horse slant with living quarters. Can stop in Albuquerque.");
  await page.getByRole("button", { name: "Post it" }).click();
  await expect(page.getByText(/Posted: room from Texas to Arizona/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Your posts" }).or(page.locator("section", { has: page.getByRole("heading", { name: "Your posts" }) })).getByText(`${town}, TX to Scottsdale, AZ`)).toBeVisible();

  const ctx = await browser.newContext({ ...info.project.use });
  const p2 = await ctx.newPage();
  const b = await signUpMember(p2, "rider");
  await p2.goto("/travel/haul?from=TX&to=AZ");
  const post = p2.getByLabel(`Has room: ${town}, TX to Scottsdale, AZ`);
  await expect(post).toBeVisible();
  await expect(post.getByText("Posted by Casey R.")).toBeVisible();
  await checkA11y(p2, "haul");
  await post.getByRole("button", { name: "Ask for a quote" }).click();
  await expect(post.getByLabel(/Quote request to/)).toHaveValue(/Could you give me a quote/);
  await checkA11y(p2, "haul-quote");
  await shot(p2, info, "haul-board");
  await post.getByRole("button", { name: "Send" }).click();
  await expect(p2.getByText(/Sent to Casey R\./)).toBeVisible();
  const msgs = await sql<{ n: string }>(
    `select count(*) n from horsegpt_lockbox.dm_messages m join horsegpt_lockbox.links l on l.link_id = m.sender_link
      join auth.users u on u.id = l.user_id where u.email = $1 and m.body like '%quote%'`, [b]);
  expect(Number(msgs[0].n)).toBe(1);
  // Filters that don't match show a plain empty state.
  await p2.goto("/travel/haul?from=AK");
  await expect(p2.getByRole("heading", { name: "No posts match" })).toBeVisible();
  await ctx.close();

  await page.reload();
  await page.getByRole("button", { name: "Close this post" }).click();
  await expect(page.getByText("Closed", { exact: true })).toBeVisible();
  const [row] = await sql<{ status: string }>("select h.status from horsegpt.haul_posts h join auth.users u on u.id = h.created_by where u.email = $1", [a]);
  expect(row.status).toBe("closed");
});

test("the hauling board shows the daily limit in plain words", async ({ page }) => {
  const email = await signUpMember(page, "limit");
  const uid = await userId(email);
  await sql(`insert into horsegpt.haul_posts (created_by, kind, from_state, to_state, leave_on)
             select $1, 'need_ride', 'TX', 'OK', current_date + 3 from generate_series(1, 20)`, [uid]);
  await page.goto("/travel/haul");
  await page.getByLabel("I need a ride").check();
  await page.getByLabel("From state").selectOption("TX");
  await page.getByLabel("To state").selectOption("OK");
  await page.getByLabel("Leaving on").fill(inDays(3));
  await page.getByRole("button", { name: "Post it" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "20 times today" })).toBeVisible();
});

test("add a travel stop: it shows as waiting for review to me, and not to others", async ({ page, browser }, info) => {
  await signUpMember(page, "stops");
  await page.goto("/travel/stops");
  await expect(page.getByRole("heading", { name: "Places to stop and haul", level: 1 })).toBeVisible();
  await checkA11y(page, "stops-empty");
  await page.getByRole("link", { name: "Add a stop" }).first().click();
  await checkA11y(page, "stop-new");
  const name = `Red Barn Layover ${Date.now()}`;
  await page.getByLabel("Name of the place").fill(name);
  await page.getByLabel("Town").fill("Tucumcari");
  await page.getByLabel("State").selectOption("NM");
  await page.getByLabel("Website (optional)").fill("http://not-secure.example");
  await page.getByLabel("Stalls (optional)").fill("24");
  await page.getByLabel("Room to park a rig").selectOption("yes");
  await page.getByLabel("Paddocks or turnout").selectOption("yes");
  // The browser stops http:// links before they're sent; fix it to https.
  await page.getByLabel("Website (optional)").fill("https://example.com/red-barn");
  await page.getByLabel("Price (optional)").fill("$35 a stall a night");
  await page.getByRole("button", { name: "Add this stop" }).click();
  await expect(page).toHaveURL(/\/travel\/stops\?state=NM&added=1/);
  const card = page.locator("li", { hasText: name });
  await expect(card.getByText("Waiting for review")).toBeVisible();
  await expect(card.getByText("24 stalls")).toBeVisible();
  await expect(card.getByRole("link", { name: /Open in maps/ })).toHaveAttribute("href", /google\.com\/maps/);
  await checkA11y(page, "stops");
  await shot(page, info, "stops");

  const ctx = await browser.newContext({ ...info.project.use });
  const p2 = await ctx.newPage();
  await signUpMember(p2, "stops2");
  await p2.goto("/travel/stops?state=NM");
  await expect(p2.getByText(name)).toHaveCount(0);
  // Once an admin lists it, everyone sees it.
  await sql("update horsegpt.travel_stops set status = 'listed' where name = $1", [name]);
  await p2.reload();
  await expect(p2.getByText(name)).toBeVisible();
  await expect(p2.getByText("Waiting for review")).toHaveCount(0);
  await ctx.close();
});

test("roadside help opens with 911, steps and saved emergency contacts", async ({ page }, info) => {
  await signUpMember(page, "roadside");
  await page.goto("/travel");
  await page.getByRole("link", { name: /Roadside help/ }).click();
  await expect(page.getByRole("heading", { name: "Roadside help", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: /Call 911/ })).toHaveAttribute("href", "tel:911");
  await expect(page.getByText("Leave the horses in the trailer.", { exact: false })).toBeVisible();
  await page.getByText("Horse down in the trailer").click();
  await expect(page.getByText(/Don't climb in with a struggling horse/)).toBeVisible();
  await page.getByText("Add an emergency contact").click();
  await page.getByLabel("Name").fill("Barn manager");
  await page.getByLabel("Phone").fill("555-010-0199");
  await page.getByRole("button", { name: "Save contact" }).click();
  await expect(page.getByRole("link", { name: /Call Barn manager/ })).toHaveAttribute("href", "tel:5550100199");
  await checkA11y(page, "roadside");
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({ latitude: 35.1717, longitude: -103.7249 });
  await page.getByRole("button", { name: "Share my location" }).click();
  await expect(page.getByText(/maps\.google\.com\/\?q=35\.17170,-103\.72490/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Text it" })).toHaveAttribute("href", /^sms:/);
  await shot(page, info, "roadside");
  // Once loaded it keeps working with no signal: the steps are on the page.
  await page.context().setOffline(true);
  await page.getByText("Trailer fire or smoke").click();
  await expect(page.getByText(/Call 911 right away/)).toBeVisible();
  await page.context().setOffline(false);
});

test("import a GPX ride and see it; import horses and health records from CSV with row checks", async ({ page }, info) => {
  const email = await signUpMember(page, "importer");
  await page.goto("/connect");
  await checkA11y(page, "connect");
  await page.getByRole("link", { name: /Import rides, horses and health records/ }).click();
  await expect(page.getByRole("heading", { name: "Import", level: 1 })).toBeVisible();
  await checkA11y(page, "import");

  await page.getByLabel("GPX files (up to 20 at once)").setInputFiles({ name: "ride.gpx", mimeType: "application/gpx+xml", buffer: readFileSync(`${process.cwd()}/tests/fixtures/ride.gpx`) });
  await expect(page.getByText("Morning trail ride")).toBeVisible();
  await expect(page.getByText(/0\.28\s*miles/)).toBeVisible();
  await page.getByRole("button", { name: "Save 1 ride" }).click();
  await expect(page.getByText("Ride saved.")).toBeVisible();
  const recent = page.locator("section", { has: page.getByRole("heading", { name: "Recent imported rides" }) });
  await expect(recent.getByText("Morning trail ride")).toBeVisible();
  await expect(recent.getByText(/0\.28 miles · 30 minutes/)).toBeVisible();
  const [log] = await sql<{ source: string; minutes: number; pts: number }>(
    "select l.source, l.minutes, jsonb_array_length(l.route->'coordinates') pts from horsegpt.training_logs l join auth.users u on u.id = l.rider_id where u.email = $1", [email]);
  expect(log).toEqual({ source: "import", minutes: 30, pts: 5 });

  // Horses: one good row, one bad row (sex), preview first, then save.
  const horsesSection = page.locator("section", { has: page.getByRole("heading", { name: "Horses (CSV)" }) });
  await expect(horsesSection.getByRole("link", { name: "Download the CSV template" })).toHaveAttribute("download", "horsegpt-horses.csv");
  await horsesSection.getByLabel("CSV file of horses").setInputFiles({ name: "horses.csv", mimeType: "text/csv",
    buffer: Buffer.from("name,registered_name,breed,sex,color,foal_year\nDash,Dashing Fame,Quarter Horse,gelding,sorrel,2016\nPepper,,Paint,unicorn,bay,2019\n") });
  await horsesSection.getByRole("button", { name: "Check the file" }).click();
  await expect(horsesSection.getByText("1 of 2 rows look right.", { exact: false })).toBeVisible();
  await expect(horsesSection.getByText(/Sex should be one of/)).toBeVisible();
  await checkA11y(page, "import-preview");
  await shot(page, info, "import-preview");
  await horsesSection.getByRole("button", { name: "Save 1 row" }).click();
  await expect(horsesSection.getByText(/Saved 1 horse\. 1 rows with problems were skipped/)).toBeVisible();
  const horses = await sql<{ name: string; barn_name: string }>("select a.name, a.barn_name from horsegpt.animals a join auth.users u on u.id = a.owner_id where u.email = $1", [email]);
  expect(horses).toEqual([{ name: "Dashing Fame", barn_name: "Dash" }]);

  // Health records for that horse.
  const health = page.locator("section", { has: page.getByRole("heading", { name: "Health records (CSV)" }) });
  await health.getByLabel("CSV file of health records").setInputFiles({ name: "health.csv", mimeType: "text/csv",
    buffer: Buffer.from(`date,horse,kind,details\n2026-03-04,Dash,Coggins test,Negative\n3/5/2026,Dash,vaccine,West Nile\n2026-03-06,Nobody,Vaccine,\n`) });
  await health.getByRole("button", { name: "Check the file" }).click();
  await expect(health.getByText(/No horse named "Nobody"/)).toBeVisible();
  await health.getByRole("button", { name: "Save 2 rows" }).click();
  await expect(health.getByText(/Saved 2 health records/)).toBeVisible();
  const recs = await sql<{ kind: string }>("select r.kind from horsegpt.care_records r join auth.users u on u.id = r.created_by where u.email = $1 order by r.occurred_on", [email]);
  expect(recs.map((r) => r.kind)).toEqual(["coggins", "vaccine"]);
  await page.reload();
  await shot(page, info, "import");
});

test("add a barn camera link and open it; make a calendar link that serves the calendar", async ({ page, request }, info) => {
  const email = await signUpMember(page, "camera");
  await page.goto("/connect/cameras");
  await expect(page.getByRole("heading", { name: "No cameras yet" })).toBeVisible();
  await checkA11y(page, "cameras-empty");
  await page.getByLabel("Camera name").fill("Foaling stall");
  await page.getByLabel("Camera link").fill("https://example.com/cams/foaling");
  await expect(page.getByLabel("What kind of link is it?")).toHaveValue("page");
  await page.getByRole("button", { name: "Save camera" }).click();
  await expect(page.getByRole("heading", { name: "Foaling stall" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Open Foaling stall/ })).toHaveAttribute("href", "https://example.com/cams/foaling");
  await checkA11y(page, "camera");
  await page.goto("/connect/cameras");
  await page.getByLabel("Camera name").fill("Barn aisle");
  await page.getByLabel("Camera link").fill("https://example.com/live/aisle.m3u8");
  await expect(page.getByLabel("What kind of link is it?")).toHaveValue("hls");
  await page.getByRole("button", { name: "Save camera" }).click();
  await expect(page.getByLabel("Live: Barn aisle")).toBeVisible();
  await page.goto("/connect/cameras");
  await expect(page.getByRole("link", { name: /Foaling stall/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Barn aisle/ })).toBeVisible();
  await checkA11y(page, "cameras");
  await shot(page, info, "cameras");
  // http links are refused in plain words.
  await page.getByLabel("Camera name").fill("Old cam");
  await page.getByLabel("Camera link").evaluate((el: HTMLInputElement) => { el.type = "text"; el.removeAttribute("pattern"); });
  await page.getByLabel("Camera link").fill("http://192.168.1.20/cam");
  await page.getByRole("button", { name: "Save camera" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "has to start with https://" })).toBeVisible();

  // Calendar link: a dated item comes through as iCalendar.
  const uid = await userId(email);
  await sql(`insert into horsegpt.calendar_events (created_by, area_code, kind, title, starts_at, all_day, tz)
             values ($1, 'travel', 'trip', 'Leave for the rodeo', now() + interval '3 days', true, 'America/Denver')`, [uid]);
  await page.goto("/connect");
  await page.getByLabel("Name this link (optional)").fill("Google on my phone");
  await page.getByRole("button", { name: "Make a calendar link" }).click();
  const url = await page.getByLabel("Your private calendar link").inputValue();
  expect(url).toMatch(/\/api\/calendar-feed\/[A-Za-z0-9_-]+\.ics$/);
  await checkA11y(page, "connect-feed");
  await shot(page, info, "connect");
  const ics = await request.get(url);
  expect(ics.status()).toBe(200);
  const body = await ics.text();
  expect(body).toContain("BEGIN:VCALENDAR");
  expect(body).toContain("SUMMARY:Leave for the rodeo");
  await page.reload();
  await page.getByRole("button", { name: "Turn off" }).click();
  await expect(page.getByRole("button", { name: "Turn off" })).toHaveCount(0);
  expect((await request.get(url)).status() === 200 && !(await (await request.get(url)).text()).includes("Leave for the rodeo")).toBe(true);
});
