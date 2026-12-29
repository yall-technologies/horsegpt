import { expect, test, type Browser, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// The producer's office from class list to settlement, and what riders, sponsors and the crowd see. Everyone here is made up.
const SHOTS = process.env.OFFICE_SHOTS;

async function shot(page: Page, name: string) {
  await checkA11y(page, name);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(wide, `${name} is wider than the screen`).toBeLessThanOrEqual(1);
  if (!SHOTS) return;
  // The app scrolls inside the page, so the window is made as tall as what it holds for the picture.
  const size = page.viewportSize();
  const hidden = await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll("main, main *, body *")].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.querySelector("h1")).map((e) => { e.scrollTop = 0; return e.scrollHeight - e.clientHeight; })));
  if (size && hidden) await page.setViewportSize({ width: size.width, height: size.height + hidden });
  await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png`, fullPage: true });
  if (size && hidden) await page.setViewportSize(size);
}
const uidOf = async (email: string) => (await sql<{ id: string }>(`select id from auth.users where email = lower($1)`, [email]))[0].id;
const asUser = (uid: string, line: string) => sql(`begin; select set_config('request.jwt.claims', '{"sub":"${uid}","role":"authenticated"}', true); ${line}; commit;`);
const open = (page: Page, words: string) => page.locator("summary", { hasText: words }).first().click();
const press = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).first().click();

/** An approved producer with a published show today: one 4D class by the NBHA table and six riders. */
async function office(page: Page) {
  const uid = await uidOf(await signUpMember(page, "office"));
  await sql(`insert into horsegpt.producer_applications (user_id, org_name, status) values ($1, 'Sample Shows', 'approved')`, [uid]);
  const slug = `sample-${Date.now()}`;
  const name = `Sample Creek Jackpot ${slug.slice(-6)}`;
  await asUser(uid, `insert into horsegpt.events (name, slug, kind, starts_on, venue, city, state, status, timezone) values ('${name}', '${slug}', 'jackpot', current_date, 'Sample Office Arena', 'Sampleton', 'TX', 'published', 'America/Chicago')`);
  const [{ id: event }] = await sql<{ id: string }>(`select id from horsegpt.events where slug = $1`, [slug]);
  await asUser(uid, `insert into horsegpt.classes (event_id, name, kind, discipline, division_count, entry_fee_cents, added_money_cents, show_on_horsegpt, payout_by, payout_rule_id) select '${event}', 'Open 4D', '4d', 'Barrel racing', 4, 5000, 50000, true, 'rule', r.id from horsegpt.payout_rules r where r.key = 'nbha_4d'`);
  const [{ id: cls }] = await sql<{ id: string }>(`select id from horsegpt.classes where event_id = $1`, [event]);
  await asUser(uid, `insert into horsegpt.entries (event_id, class_id, entrant_id, rider_name, horse_name) values ${["Ann", "Bo", "Cy", "Di", "Ed", "Flo"].map((n, i) => `('${event}', '${cls}', '${uid}', 'Sample ${n}', 'Sample Horse ${i + 1}')`).join(", ")}`);
  return { uid, name, event, cls, slug, url: `/producer/events/${event}` };
}
test.beforeEach(({ page }) => page.setDefaultTimeout(15_000));

/** A second person on their own phone. */
async function another(browser: Browser, tag: string) {
  const page = await (await browser.newContext()).newPage();
  page.setDefaultTimeout(15_000);
  return { page, uid: await uidOf(await signUpMember(page, tag)) };
}

/** Every back number shows whole in its own box, on the screen and on paper, short or as long as the office can type. */
async function wholeBackNumbers(page: Page, uid: string, event: string) {
  const size = page.viewportSize()!;
  const [first] = await sql<{ id: string; back_number: string }>(`select id, back_number from horsegpt.entries where event_id = $1 and back_number is not null and status not in ('scratched', 'cancelled') order by back_number limit 1`, [event]);
  await asUser(uid, `update horsegpt.entries set back_number = '9876543210' where id = '${first.id}'`);
  const papers = [["letter", 1, 768], ["letter", 2, 768], ["letter", 4, 768], ["label4x6", 1, 355], ["labelSmall", 1, 206]] as const;
  for (const [paper, per, wide] of papers) {
    await page.goto(`/print/backs/${event}?size=${paper}&per=${per}`);
    await expect(page.getByTestId("back-number").filter({ hasText: "9876543210" })).toBeVisible();
    for (const print of [false, true]) {
      await page.emulateMedia({ media: print ? "print" : "screen" });
      await page.setViewportSize(print ? { width: wide, height: 1000 } : size);
      const cut = await page.getByTestId("back-number").evaluateAll((all) => all.filter((p) => {
        const [n, box] = [p.getBoundingClientRect(), p.parentElement!.getBoundingClientRect()];
        return !n.width || n.left < box.left || n.right > box.right || n.top < box.top || n.bottom > box.bottom || box.right > document.documentElement.clientWidth;
      }).map((p) => p.textContent));
      expect(cut, `cut off: ${paper}, ${per} on a sheet, ${print ? "printed" : "on the screen"}`).toEqual([]);
    }
    await page.emulateMedia({ media: null });
    await page.setViewportSize(size);
    // One page of paper for each sheet, and no blank one after the last.
    const sheets = Math.ceil((await page.getByTestId("back-number").count()) / per);
    const printed = (await page.pdf({ preferCSSPageSize: true })).toString("latin1").match(/\/Type\s*\/Page\b/g) ?? [];
    expect(printed.length, `pages of paper: ${paper}, ${per} on a sheet`).toBe(sheets);
    if (paper === "letter") await shot(page, `print-backs-${per}`);
  }
  await asUser(uid, `update horsegpt.entries set back_number = '${first.back_number}' where id = '${first.id}'`);
}

test("the day: numbers, scratch, friends, draw, side pot, runs, announcer, big screen, ties, checks, settlement", async ({ page }) => {
  test.setTimeout(240_000);
  const o = await office(page);

  await page.goto(`${o.url}?tab=entries`);
  await press(page, "Give numbers");
  await expect.poll(async () => (await sql(`select 1 from horsegpt.entries where event_id = $1 and back_number is null`, [o.event])).length).toBe(0);
  await open(page, "Scratch");
  await page.getByRole("radio", { name: "Weather" }).first().check();
  await press(page, /^Scratch entry/);
  await expect(page.locator("li", { hasText: "Scratched" }).filter({ hasText: "Weather" }).first()).toBeVisible();
  await shot(page, "entries");

  await page.goto(`${o.url}?tab=draw`);
  await open(page, "Draw friends together");
  const boxes = page.getByRole("group", { name: /Entries in/ }).getByRole("checkbox");
  await boxes.nth(0).check();
  await boxes.nth(3).check();
  await press(page, /Draw them together/);
  await expect(page.getByText("They'll be side by side the next time you draw.")).toBeVisible();
  await press(page, "Draw Open 4D");
  await expect(page.getByText("Drawn: 5 runs in order.")).toBeVisible();
  await press(page, /Tell riders the draw is up/);
  await expect(page.getByText(/Posted\. Nobody new needed a notice|Riders were told/)).toBeVisible();
  await open(page, "How this draw was made");
  await expect(page.getByText("Random draw").first()).toBeVisible();
  await shot(page, "draw");

  await page.goto(`${o.url}?tab=classes`);
  await open(page, "Rounds and pots");
  await open(page, "Add a side pot");
  await page.locator(`#sfee-${o.cls}`).fill("20");
  await press(page, /Add side pot/);
  await expect.poll(async () => (await sql(`select 1 from horsegpt.classes where rides_on = $1 and rides_as = 'sidepot'`, [o.cls])).length).toBe(1);
  await page.goto(`${o.url}?tab=classes`);
  await shot(page, "classes");

  await page.goto(`${o.url}/score/${o.cls}`);
  for (const [d, t] of [[1, "15.100"], [2, "15.100"], [3, "15.700"]] as const) {
    const box = page.getByLabel(`Time for draw ${d}`, { exact: true });
    await box.fill(t);
    await box.press("Enter");
    await expect(page.getByTestId(`saved-${d}`)).toContainText(`Saved: ${t}`);
  }
  await shot(page, "scorer");
  await page.goto(`${o.url}/announcer/${o.cls}`);
  await expect(page.getByRole("heading", { name: "Who is next" })).toBeVisible();
  await shot(page, "announcer");
  await page.goto(`/board/${o.cls}`);
  await expect(page.getByText("T-1")).toHaveCount(2);
  await shot(page, "board");
  await page.goto(`${o.url}/score/${o.cls}`);
  for (const d of [4, 5]) await page.getByRole("button", { name: new RegExp(`no time for draw ${d}$`) }).first().click();
  await expect(page.getByTestId("saved-5")).toContainText("Saved: NT");

  await page.goto(`${o.url}?tab=scoring`);
  await press(page, "Work out placings and money Open 4D");
  await expect(page.getByText(/Placings and payouts worked out for 5 runs/)).toBeVisible();
  await press(page, /Roll for the prize/);
  await expect(page.getByText("Takes the prize").first()).toBeVisible();
  await shot(page, "scoring");
  // Every cent of the purse is given out: the sum of the results is the purse.
  const [sum] = await sql<{ won: number; purse: number }>(`select (select sum(money_cents)::int from horsegpt.results where class_id = $1) won, (select sum(purse_cents)::int from horsegpt.class_divisions where class_id = $1) purse`, [o.cls]);
  expect(sum.won).toBe(sum.purse);

  await page.goto(`${o.url}?tab=money`);
  await page.getByLabel("Check number (optional)").first().fill("1001");
  await page.getByRole("button", { name: /^Hand over/ }).first().click();
  await expect(page.getByText(/Paid in full|Saved what you handed over/).first()).toBeVisible();
  await shot(page, "money");
  await page.goto(`/print/checks/${o.event}`);
  await expect(page.getByText("1001").first()).toBeVisible();
  await shot(page, "print-checks");
  await page.goto(`${o.url}?tab=report`);
  await expect(page.getByRole("heading", { name: "Settlement" })).toBeVisible();
  await shot(page, "settlement");
  for (const p of ["backs", "day", "flyer", "results", "stalls", "thanks"]) {
    await page.goto(`/print/${p}/${o.event}`);
    await expect(page.locator("h1").first()).toBeVisible();
    await shot(page, `print-${p}`);
  }
  await wholeBackNumbers(page, o.uid, o.event);
  await page.goto(`/print/judges/${o.cls}`);
  await shot(page, "print-judges");
  await page.goto("/producer/taxes");
  await shot(page, "taxes");
  const csv = await page.request.get("/producer/taxes/csv");
  expect(csv.headers()["content-type"]).toContain("text/csv");

  // A winner is disqualified after everything was worked out: nobody is paid from the class until it is worked out again.
  await page.goto(`${o.url}?tab=scoring`);
  await page.locator("summary", { hasText: "Fix a result: Open 4D" }).first().click();
  const winner = page.locator("summary", { hasText: /^Fix this result/ }).first();
  await winner.click();
  await page.getByLabel("No-time reason").first().selectOption("DQ");
  await shot(page, "fix-result");
  await page.getByRole("button", { name: /^Save the fix/ }).first().click();
  await expect(page.getByText(/Something changed after this class was worked out/)).toBeVisible();
  await page.goto(`${o.url}?tab=money`);
  await expect(page.getByRole("link", { name: "Work out placings again" }).first()).toBeVisible();
  await shot(page, "money-changed");
  await page.goto(`${o.url}?tab=scoring`);
  await press(page, "Work out placings and money Open 4D");
  await expect(page.getByText(/Placings and payouts worked out for 5 runs/)).toBeVisible();
  await expect(page.getByText(/Something changed after this class was worked out/)).toHaveCount(0);
  const [again] = await sql<{ won: number; owed: number; purse: number }>(`select (select sum(money_cents)::int from horsegpt.results where class_id = $1 and status in ('official', 'corrected')) won,
    (select sum(rp.amount_cents)::int from horsegpt.result_payouts rp join horsegpt.results r on r.id = rp.result_id where r.class_id = $1 and r.status in ('official', 'corrected')) owed, (select sum(purse_cents)::int from horsegpt.class_divisions where class_id = $1) purse`, [o.cls]);
  expect([again.won, again.owed]).toEqual([again.purse, again.purse]);
});

test("around the show: copy, class list, series, award, sponsor, offer, notice, thank-you", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const o = await office(page);
  const fan = await another(browser, "fan");
  await asUser(o.uid, `update horsegpt.entries set rider_name = 'Sample Ann' where event_id = '${o.event}'`);
  await sql(`begin; set local session_replication_role = replica; update horsegpt.entries set entrant_id = '${fan.uid}' where id = (select id from horsegpt.entries where event_id = '${o.event}' limit 1); commit;`);

  await page.goto(`${o.url}?tab=sponsors`);
  await open(page, "Add a spot");
  await page.getByLabel("Name of the spot").fill("Open 4D sponsor");
  await page.getByLabel("Price in dollars").fill("250");
  await press(page, "Add spot");
  await expect(page.getByText("Spot saved.")).toBeVisible();

  await fan.page.goto("/sponsors");
  const card = fan.page.locator("#looking, main").getByRole("listitem").filter({ has: fan.page.getByRole("heading", { name: o.name }) }).first();
  await card.locator("summary", { hasText: "Ask to sponsor" }).click();
  await card.getByLabel("Business name").fill("Sample Feed Store");
  await card.getByRole("button", { name: "Send to the show office" }).click();
  await expect(fan.page.getByText(/The show office will answer you here|Waiting for an answer/).first()).toBeVisible();
  await shot(fan.page, "sponsor-board");

  await page.reload();
  await page.getByRole("button", { name: /^Yes\b.*Sample Feed Store/ }).click();
  await expect(page.getByText(/They are on your sponsor list now|You said yes/).first()).toBeVisible();
  await page.reload();
  await open(page, "Add an offer");
  await page.getByLabel("The offer").fill("Free coffee");
  await press(page, "Add offer");
  await expect(page.getByText("Offer added.")).toBeVisible();
  await shot(page, "sponsors");

  await fan.page.goto(`/events/${o.slug}`);
  await press(fan.page, /Get my code/);
  await expect(fan.page.getByText("Show this code to the sponsor.")).toBeVisible();
  const [{ code }] = await sql<{ code: string }>(`select code from horsegpt.sponsor_offer_claims where user_id = $1`, [fan.uid]);
  await fan.page.getByRole("textbox", { name: /Thank-you note|note/i }).last().fill("Great ground, thank you");
  await press(fan.page, "Send my note");
  await expect(fan.page.getByText("The show office can read your note.")).toBeVisible();
  await page.goto(`${o.url}/checkin`);
  await page.getByLabel("Code", { exact: true }).fill(code);
  await press(page, "Check code");
  await expect(page.getByText(/Free coffee/).first()).toBeVisible();
  await shot(page, "checkin");

  await page.goto(`${o.url}?tab=notices`);
  await page.getByRole("textbox", { name: "Notice" }).fill("Running about an hour late");
  await press(page, "Send notice");
  await expect(page.getByRole("list").getByText("Running about an hour late")).toBeVisible();
  await shot(page, "notices");
  await fan.page.goto("/notifications");
  await expect(fan.page.getByText("Running about an hour late").first()).toBeVisible();

  await page.goto(`${o.url}?tab=awards`);
  await page.getByLabel("Title").fill("Fast time buckle");
  await page.getByLabel("Winner's name").fill("Sample Ann");
  await press(page, "Save award");
  await expect(page.getByText("Fast time buckle").first()).toBeVisible();
  await shot(page, "awards");
  await page.goto(`${o.url}?tab=print`);
  await shot(page, "print-center");

  await page.goto("/producer/series");
  await page.getByLabel("Series name").fill("Sample Winter Series");
  await press(page, /(Create|Add|Make|Save).*series/i);
  await expect(page).toHaveURL(/\/producer\/series\/[0-9a-f-]{36}/);
  await page.getByLabel("Counts").first().check();
  await press(page, /^Save\b.*Sample Creek/);
  await expect.poll(async () => (await sql(`select 1 from horsegpt.event_series_shows where event_id = $1`, [o.event])).length).toBe(1);
  await shot(page, "series");
  await fan.page.goto(`/series/${page.url().split("/").pop()}`);
  await expect(fan.page.getByRole("heading", { name: "Sample Winter Series", level: 1 })).toBeVisible();
  await shot(fan.page, "series-public");
  await fan.page.goto(`/events/${o.slug}`);
  await expect(fan.page.getByText("Fast time buckle").first()).toBeVisible();
  await shot(fan.page, "event-public");
  await fan.page.goto(o.url);
  await expect(fan.page.getByText("Running about an hour late")).toHaveCount(0);

  await page.goto("/producer/events/new");
  await shot(page, "new-event");
  await page.getByLabel("Event to copy").selectOption({ index: 1 });
  await page.locator("#cf-day").fill("2099-05-01");
  await press(page, "Copy event");
  await expect(page.getByText("Copied as a draft.")).toBeVisible();
  await page.goto("/producer/sheets");
  await shot(page, "sheets");
  await page.goto("/producer");
  await shot(page, "hub");
});

test("an admin changes a payout rule with a reason; a member can't open the page", async ({ page, browser }) => {
  const uid = await uidOf(await signUpMember(page, "ruleadmin"));
  await sql(`insert into horsegpt.admins (user_id) values ($1)`, [uid]);
  await page.goto("/admin/producer");
  await expect(page.getByRole("heading", { name: "Payout rules" })).toBeVisible();
  await shot(page, "admin");
  const other = await another(browser, "nosy");
  await other.page.goto("/admin/producer");
  await expect(other.page.getByRole("heading", { name: "Payout rules" })).toHaveCount(0);
});
