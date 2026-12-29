import { expect, test, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Organizer side of events: become a producer, create and publish an event, draw, score (typed, no-time,
// timer CSV import), finalize placings and payouts, arena status, gate check-in, office money, payout calculator.

const code = (id: string) => id.replace(/-/g, "").slice(0, 8).toUpperCase();

async function userId(email: string) {
  const [u] = await sql<{ id: string }>(`select id from auth.users where email = lower($1)`, [email]);
  return u.id;
}

async function seedEntries(uid: string, eventId: string, classId: string) {
  // Acts as the event owner (auth.uid()) so the entry checks treat these as office entries.
  const rows = Array.from({ length: 8 }, (_, i) =>
    `('${eventId}', '${classId}', '${uid}', 'Rider ${String.fromCharCode(65 + i)}', 'Horse ${i + 1}', 'entered', '${101 + i}')`).join(",\n");
  await sql(`begin;
    select set_config('request.jwt.claims', '{"sub":"${uid}","role":"authenticated"}', true);
    insert into horsegpt.entries (event_id, class_id, entrant_id, rider_name, horse_name, status, back_number) values ${rows};
    commit;`);
  return sql<{ id: string; back_number: string; horse_name: string }>(`select id, back_number, horse_name from horsegpt.entries where class_id = $1 order by back_number`, [classId]);
}

async function scoreDraw(page: Page, draw: number, time: string) {
  const box = page.getByLabel(`Time for draw ${draw}`, { exact: true });
  await box.fill(time);
  await box.press("Enter");
  await expect(page.getByTestId(`saved-${draw}`)).toContainText(`Saved: ${time}`);
}

test("run an event as organizer: create, publish, draw, score, finalize, arena status, check in, money", async ({ page }) => {
  test.setTimeout(240_000);
  const email = await signUpMember(page, "producer");
  const uid = await userId(email);

  // Become a producer: apply, then staff approve (done here in the database).
  await page.goto("/producer");
  await expect(page.getByRole("heading", { name: "Producer", level: 1 })).toBeVisible();
  await checkA11y(page, "producer-hub-empty");
  await page.getByLabel("Name your events run under").fill("Test Barrel Productions");
  await page.getByRole("button", { name: "Send application" }).click();
  await expect(page.getByText("We're checking Test Barrel Productions.")).toBeVisible();
  await sql(`update horsegpt.producer_applications set status = 'approved', reviewed_at = now() where user_id = $1`, [uid]);

  // Create the event.
  await page.goto("/producer");
  await expect(page.getByText(/approved producer/)).toBeVisible();
  await page.getByRole("link", { name: "Create an event" }).first().click();
  await expect(page).toHaveURL(/\/producer\/events\/new$/);
  await checkA11y(page, "producer-new-event");
  const name = `Winter 4D Jackpot ${Date.now()}`;
  await page.getByLabel("Event name").fill(name);
  await page.getByLabel("Disciplines").fill("Barrel racing");
  await page.getByLabel("First day").fill("2027-01-16");
  await page.getByLabel("City").fill("Stephenville");
  await page.getByLabel("State").fill("TX");
  await page.getByLabel("Latitude").fill("32.22");
  await page.getByLabel("Longitude").fill("-98.20");
  await page.getByRole("button", { name: "Create event" }).click();
  await expect(page).toHaveURL(/\/producer\/events\/[0-9a-f-]{36}\?tab=classes/);
  const eventId = /events\/([0-9a-f-]{36})/.exec(page.url())![1];

  // A 4D class and a stall on the price list.
  await page.locator("#new-name").fill("Open 4D");
  await page.locator("#new-fee").fill("50");
  await page.locator("#new-office").fill("10");
  await page.locator("#new-added").fill("500");
  await page.locator("#new-places").fill("4");
  await page.getByRole("button", { name: "Add class" }).click();
  await expect(page.getByText("Added Open 4D.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Open 4D" })).toBeVisible();
  await page.getByLabel("Name on the list").fill("Stall, per night");
  await page.getByLabel("Price ($)").fill("35");
  await page.getByLabel("Priced per night").check();
  await page.getByRole("button", { name: "Add to price list" }).click();
  await expect(page.getByText("Added Stall, per night.")).toBeVisible();
  await expect(page.getByText("$35 a night")).toBeVisible();
  await checkA11y(page, "producer-classes");
  const [cls] = await sql<{ id: string; division_count: number }>(`select id, division_count from horsegpt.classes where event_id = $1`, [eventId]);
  expect(cls.division_count).toBe(4);

  // Publish.
  await page.getByRole("link", { name: "Details" }).click();
  await page.getByRole("button", { name: "Publish event" }).click();
  await expect(page.getByText("Published: members can find it and enter.")).toBeVisible();
  await checkA11y(page, "producer-details");
  const [ev] = await sql<{ status: string; lat: string }>(`select status, lat from horsegpt.events where id = $1`, [eventId]);
  expect(ev.status).toBe("published");
  expect(Number(ev.lat)).toBeCloseTo(32.22);

  // Eight entries, then the draw.
  const entries = await seedEntries(uid, eventId, cls.id);
  expect(entries).toHaveLength(8);
  await page.goto(`/producer/events/${eventId}?tab=draw`);
  await page.getByLabel("Seconds per run (optional)").fill("90");
  await page.getByLabel("Drag every (runs)").fill("5");
  await page.getByRole("button", { name: "Draw Open 4D" }).click();
  await expect(page.getByText("Drawn: 8 runs in order.")).toBeVisible();
  await expect(page.getByRole("table", { name: "Order of go for Open 4D" }).getByRole("row")).toHaveCount(9);
  await checkA11y(page, "producer-draw");
  const print = await page.getByRole("link", { name: /Print the draw/ }).getAttribute("href");
  await page.goto(print!);
  await expect(page.getByRole("heading", { name: "Open 4D: order of go" })).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(9);

  // Score: five typed times, one no-time, two from a timer's CSV export.
  await page.goto(`/producer/events/${eventId}/score/${cls.id}`);
  await expect(page.getByRole("heading", { name: "Score: Open 4D" })).toBeVisible();
  await checkA11y(page, "producer-scorer");
  for (const [d, t] of [[1, "15.100"], [2, "15.350"], [3, "15.700"], [4, "16.200"], [5, "16.800"]] as const) await scoreDraw(page, d, t);
  await page.getByRole("button", { name: /^NT\s?: no time for draw 6$/ }).click();
  await expect(page.getByTestId("saved-6")).toContainText("Saved: NT");
  await page.getByLabel("Timer export file").setInputFiles({ name: "timer.csv", mimeType: "text/csv", buffer: Buffer.from("draw,time\n7,15.912\n8,16.450\n") });
  await expect(page.getByText(/2 times filled by draw number/)).toBeVisible();
  await page.getByRole("button", { name: "Save 2 filled runs" }).click();
  await expect(page.getByTestId("saved-7")).toContainText("Saved: 15.912");
  await expect(page.getByTestId("saved-8")).toContainText("Saved: 16.450");
  const [{ n }] = await sql<{ n: number }>(`select count(*)::int n from horsegpt.results where class_id = $1`, [cls.id]);
  expect(n).toBe(8);

  // Finalize: divisions, places and payouts. Purse = 8 x $40 + $500 = $820; 1D gets 35% = $287; 1st pays 40% = $114.80.
  await page.goto(`/producer/events/${eventId}?tab=scoring`);
  await expect(page.getByText("$820")).toBeVisible();
  await page.getByRole("button", { name: "Finalize Open 4D" }).click();
  await expect(page.getByText("Placings and payouts worked out for 8 runs.")).toBeVisible();
  await expect(page.getByRole("table", { name: "Open 4D: 1D" })).toContainText("$114.80");
  await expect(page.getByRole("table", { name: "Open 4D: 1D" })).toContainText("15.100");
  await expect(page.getByRole("table", { name: "Open 4D: No time" })).toContainText("NT");
  await checkA11y(page, "producer-scoring");
  const [win] = await sql<{ place: number; money_cents: string; status: string; division: string }>(
    `select place, money_cents, status, division from horsegpt.results where class_id = $1 and time_seconds = 15.100`, [cls.id]);
  expect(win).toMatchObject({ place: 1, status: "official", division: "1D" });
  expect(Number(win.money_cents)).toBe(11480);

  // Live arena status.
  await page.locator("#ar-status").selectOption("running_late");
  await page.locator("#ar-note").fill("About 20 minutes behind");
  await page.getByRole("button", { name: "Post to riders" }).click();
  await expect(page.getByText("Posted. Riders see it on the live board.")).toBeVisible();
  const [st] = await sql<{ arena_status: string }>(`select arena_status from horsegpt.events where id = $1`, [eventId]);
  expect(st.arena_status).toBe("running_late");

  // Gate check-in by entry code, then by back number.
  await page.goto(`/producer/events/${eventId}/checkin`);
  await checkA11y(page, "producer-checkin");
  await page.getByLabel("Back number or entry code").fill(code(entries[0].id).toLowerCase());
  await page.getByRole("button", { name: "Check in" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Checked in: Rider A on Horse 1" })).toBeVisible();
  await page.getByLabel("Back number or entry code").fill("102");
  await page.getByRole("button", { name: "Check in" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Checked in: Rider B on Horse 2" })).toBeVisible();
  const checked = await sql<{ id: string }>(`select id from horsegpt.entries where class_id = $1 and status = 'checked_in' and checked_in_at is not null`, [cls.id]);
  expect(checked).toHaveLength(2);

  // Office money book.
  await page.goto(`/producer/events/${eventId}?tab=money`);
  const book = page.getByRole("form", { name: "Add a money line" });
  await book.getByLabel("Amount ($)").fill("150");
  await book.getByLabel("Who (optional)").fill("Rider A");
  await book.getByRole("button", { name: "Add to the book" }).click();
  await expect(page.getByText("Added to the office book.")).toBeVisible();
  await book.getByLabel("Kind").selectOption("expense");
  await book.getByLabel("Amount ($)").fill("40");
  await book.getByLabel("Note (optional)").fill("Arena drag tractor fuel");
  await book.getByRole("button", { name: "Add to the book" }).click();
  await expect(page.getByRole("cell", { name: "Arena drag tractor fuel" })).toBeVisible();
  await expect(page.getByTestId("ledger-net")).toHaveText("$110");
  await checkA11y(page, "producer-money");

  // Report and the hub list.
  await page.getByRole("link", { name: "Report" }).click();
  await expect(page.getByRole("heading", { name: "Event report" })).toBeVisible();
  await expect(page.getByRole("table", { name: "By class" })).toContainText("$820");
  await page.goto("/producer");
  await expect(page.locator(`a[href="/producer/events/${eventId}"]`, { hasText: name }).last()).toBeVisible();
  await checkA11y(page, "producer-hub");
});

test("staff and volunteers: add a scorer picked by name/@handle and an open volunteer shift", async ({ page }) => {
  const email = await signUpMember(page, "owner2");
  const uid = await userId(email);
  const [helper] = await sql<{ public_handle: string }>(`select public_handle from horsegpt.accounts where user_id <> $1 and status = 'active' and public_handle is not null order by created_at desc limit 1`, [uid]);
  const [ev] = await sql<{ id: string }>(`insert into horsegpt.events (owner_id, name, slug, starts_on, kind) values ($1, 'Staff Test Show', $2, '2027-02-01', 'show') returning id`, [uid, `staff-test-${Date.now()}`]);
  await page.goto(`/producer/events/${ev.id}?tab=staff`);
  // type-to-search person picker (no member numbers)
  await page.getByLabel("Person", { exact: true }).fill(`@${helper.public_handle}`);
  await page.getByRole("list", { name: "Members found" }).getByRole("button").first().click();
  await page.locator("#stf-role").selectOption("scorer");
  await page.getByRole("button", { name: "Add to staff" }).click();
  await expect(page.getByText("Added. They see this event under Producer now.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Scorer / timer" })).toBeVisible();
  await page.locator("#vs-role").fill("Gate");
  await page.locator("#vs-b").fill("2027-02-01T12:00");
  await page.getByLabel("How many people").fill("2");
  await page.getByRole("button", { name: "Add shifts" }).click();
  await expect(page.getByText("Added 2 open shifts.", { exact: false })).toBeVisible();
  await page.getByLabel("Association").fill("NBHA");
  await page.getByRole("button", { name: "Add sanction" }).click();
  await expect(page.getByText("NBHA").first()).toBeVisible();
  await checkA11y(page, "producer-staff");
  const [{ n }] = await sql<{ n: number }>(`select count(*)::int n from horsegpt.volunteer_shifts where event_id = $1 and status = 'open'`, [ev.id]);
  expect(n).toBe(2);
});

test("payout calculator works for any member and checks the NBHA rule", async ({ page }) => {
  await signUpMember(page, "calc");
  await page.goto("/tools/payout");
  await checkA11y(page, "payout-empty");
  await page.getByLabel("Entries").fill("100");
  await page.getByLabel("Entry fee ($)").fill("50");
  await page.getByLabel("Office charge ($)").fill("10");
  await page.getByLabel("Added money ($)").fill("1000");
  await page.getByRole("button", { name: "Work it out" }).click();
  await expect(page.getByTestId("purse")).toHaveText("$5,000");
  await expect(page.getByText("Meets the NBHA payout rule.")).toBeVisible();
  await expect(page.getByRole("table", { name: /1D: \$1,750/ })).toContainText("$700");
  await checkA11y(page, "payout-result");
  await page.getByLabel("Office charge ($)").fill("20");
  await page.getByLabel("Added money ($)").fill("0");
  await page.getByRole("button", { name: "Work it out" }).click();
  await expect(page.getByText(/Outside the NBHA payout rule/)).toBeVisible();
});
