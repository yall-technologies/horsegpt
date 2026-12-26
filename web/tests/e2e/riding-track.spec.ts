// The tracker through the screen: switch horses, a timed session, a route, a whole day, standing still, voice, a live link and running late.
import { expect, test, type Page } from "@playwright/test";
import { SEED_PARENT, SEED_TEEN } from "../fixtures/seed-parent";
import { signUpMember, sql } from "./helpers";
import { addHorse, checkA11y, shot, userId } from "./wave6-ride-helpers";

test.describe.configure({ timeout: 300_000 });

const LAT = 40.2, LNG = -111.6;
const STEP = 0.0001; // about 11 m
const SLOW = { timeout: 60_000 };

/** The phone's GPS, its microphone and its share button, moved by hand from the test. */
async function standInPhone(page: Page) {
  await page.addInitScript(() => {
    type Hear = { onresult: ((e: unknown) => void) | null };
    const watchers = new Map<number, PositionCallback>();
    let n = 0, acc = 5;
    let pos = JSON.parse(sessionStorage.getItem("__pos") ?? "[40.2,-111.6]") as [number, number];
    const make = () => ({ timestamp: Date.now(), coords: { latitude: pos[0], longitude: pos[1], accuracy: acc, altitude: 1400, altitudeAccuracy: 5, heading: null, speed: null } }) as unknown as GeolocationPosition;
    Object.defineProperty(navigator, "geolocation", { configurable: true, value: {
      getCurrentPosition: (ok: PositionCallback) => setTimeout(() => ok(make()), 10),
      watchPosition: (ok: PositionCallback) => { watchers.set(++n, ok); setTimeout(() => ok(make()), 10); return n; },
      clearWatch: (id: number) => watchers.delete(id),
    } });
    const w = window as unknown as Record<string, unknown>;
    w.__move = (a: number, b: number, good: number) => { pos = [a, b]; acc = good; sessionStorage.setItem("__pos", JSON.stringify(pos)); for (const ok of watchers.values()) ok(make()); };
    let ears: Hear | null = null;
    w.SpeechRecognition = class { onresult = null; start() { ears = this; } stop() { ears = null; } };
    w.__hear = (words: string) => ears?.onresult?.({ results: [[{ transcript: words }]] });
    w.__said = [];
    speechSynthesis.speak = (u) => { (w.__said as string[]).push(u.text); };
  });
}
const move = (page: Page, lat: number, lng = LNG, acc = 5) =>
  page.evaluate(([a, b, c]) => (window as unknown as { __move: (...n: number[]) => void }).__move(a!, b!, c!), [lat, lng, acc]);
const hear = (page: Page, words: string) => page.evaluate((w) => (window as unknown as { __hear: (w: string) => void }).__hear(w), words);
const said = (page: Page) => page.evaluate(() => (window as unknown as { __said: string[] }).__said.join(" | "));

async function rideOn(page: Page, from: number, steps: number) {
  for (let i = 1; i <= steps; i++) { await page.waitForTimeout(1100); await move(page, LAT + (from + i) * STEP); }
}
async function rider(page: Page, tag: string) {
  await standInPhone(page);
  const email = await signUpMember(page, tag);
  return { email, uid: await userId(email) };
}
async function signIn(page: Page, who: { email: string; password: string }, next: string) {
  await page.goto(`/sign-in?next=${encodeURIComponent(next)}&method=email`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}
const start = (page: Page) => page.getByRole("button", { name: "Start ride" }).click(SLOW);
const setting = (key: string, value: number) => sql(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, String(value)]);

test("two horses in one go: each is saved as its own ride, and one led along gets a ride too", async ({ page }, info) => {
  const { email, uid } = await rider(page, "twohorse");
  for (const h of ["Alder", "Birch", "Cedar"]) await addHorse(email, h);
  await page.goto("/ride/track");
  await page.getByRole("button", { name: "Alder" }).click(SLOW);
  await start(page);
  await expect(page.getByText("within 16 ft")).toBeVisible();
  await rideOn(page, 0, 6);
  await page.getByRole("button", { name: "Switch horse" }).click();
  await page.getByRole("button", { name: "Birch" }).click();
  await page.getByRole("button", { name: "Cedar" }).click();
  await expect(page.getByRole("button", { name: "Cedar came along" })).toBeVisible();
  await checkA11y(page, "switch-horse");
  await page.getByRole("button", { name: "Ride on", exact: true }).click();
  await expect(page.getByRole("region", { name: "Horse", exact: true })).toContainText("Birch, Cedar");
  await rideOn(page, 6, 6);
  await shot(page, info, "track-two-horses");
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByText("this saves as 2 rides")).toBeVisible();
  await expect(page.getByText("Came along, saved as rides too: Cedar")).toBeVisible();
  await checkA11y(page, "save-two-horses");
  await shot(page, info, "track-save-two-horses");
  await page.getByRole("button", { name: "Save ride" }).click();
  await expect(page).toHaveURL(/\/ride$/, SLOW);
  const saved = await sql<{ name: string; m: number; visibility: string; started: boolean }>(
    `select a.name, l.distance_m::float8 m, l.visibility, l.started_at is not null started from horsegpt.training_logs l join horsegpt.animals a on a.id = l.animal_id where l.rider_id = $1 order by a.name`, [uid]);
  expect(saved.map((r) => r.name)).toEqual(["Alder", "Birch", "Cedar"]);
  expect(saved[1]!.m).toBe(saved[2]!.m);
  expect(saved.every((r) => r.m > 30 && r.visibility === "public" && r.started)).toBe(true);
});

test("hands free: start, pause, resume and finish by voice; a weak signal is said and not drawn", async ({ page }, info) => {
  await rider(page, "voice");
  await page.goto("/ride/track");
  await page.getByRole("button", { name: "Use my voice" }).click(SLOW);
  await hear(page, "start ride");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await rideOn(page, 0, 2);
  await move(page, LAT + 0.01, LNG, 400);
  await expect(page.getByText("Poor")).toBeVisible();
  await expect(page.getByText("Too weak to add to your route yet")).toBeVisible();
  await shot(page, info, "track-weak-signal");
  await hear(page, "stop that, good girl");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await hear(page, "pause");
  await expect(page.getByText("Paused. Tap Resume when you ride on.")).toBeVisible();
  await hear(page, "resume");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await hear(page, "finish my ride");
  await expect(page.getByRole("heading", { name: "Save this ride" })).toBeVisible();
  await page.getByRole("button", { name: "I'm not done, keep tracking" }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await page.getByRole("button", { name: "Finish" }).click();
  await page.getByRole("button", { name: "Throw this ride away" }).click();
  await page.getByRole("button", { name: "Yes, throw it away" }).click();
  await expect(page.getByRole("button", { name: "Start ride" })).toBeVisible();
});

test("follow a route with a timed session: steps and wandering off are said", async ({ page }, info) => {
  const { uid } = await rider(page, "follow");
  const line = Array.from({ length: 20 }, (_, i) => [LNG, LAT + i * STEP, i]);
  const [r] = await sql<{ id: string }>(`insert into horsegpt.ride_routes (user_id, name, line, distance_m, start_lat, start_lng) values ($1, 'Ditch loop', $2, 211, $3, $4) returning id`,
    [uid, JSON.stringify({ type: "LineString", coordinates: line }), LAT, LNG]);
  await sql(`insert into horsegpt.trail_reports (user_id, route_id, place, lat, lng, words) select $1, $2, 'Low bridge', $3, $4, array[(select key from horsegpt.ride_lists where list = 'trail_word' and (detail ->> 'warn')::boolean limit 1)]`, [uid, r!.id, LAT, LNG]);
  const [s] = await sql<{ key: string }>(`insert into horsegpt.ride_lists (user_id, list, key, label, detail) values ($1, 'session', 'short_set', 'Short set', $2) returning key`, [uid, JSON.stringify({ steps: [{ gait: "walk", minutes: 5 }, { gait: "trot", minutes: 2 }] })]);
  await page.goto(`/ride/track?route=${r!.id}&session=${s!.key}`);
  await expect(page.getByRole("note", { name: "Trail warnings" })).toContainText("Low bridge", SLOW);
  await start(page);
  await expect(page.getByRole("region", { name: "Short set" })).toContainText("Walk");
  await expect(page.getByRole("region", { name: "Short set" })).toContainText("Next: Trot, 2 min");
  await rideOn(page, 0, 2);
  await expect(page.getByText("You're on the route.")).toBeVisible();
  await move(page, LAT, LNG + 0.002);
  await expect(page.getByText(/You're off the route by about/)).toBeVisible();
  await checkA11y(page, "follow-route");
  await shot(page, info, "track-follow-route");
  expect(await said(page)).toContain("Walk, 5 minutes");
  expect(await said(page)).toContain("You are off the route.");
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByLabel("What kind of session")).toHaveValue("trail");
  await page.getByRole("button", { name: "Save ride" }).click();
  await expect(page).toHaveURL(/saved=1/, SLOW);
  const [log] = await sql<{ route_id: string; kind: string; animal_id: null }>(`select route_id, kind, animal_id from horsegpt.training_logs where rider_id = $1`, [uid]);
  expect(log).toEqual({ route_id: r!.id, kind: "trail", animal_id: null });
});

test("a whole day is kept as one track and opens ready to sort", async ({ page }, info) => {
  const { email, uid } = await rider(page, "wholeday");
  await addHorse(email, "Aspen");
  await addHorse(email, "Willow");
  await page.goto("/ride/day");
  await page.getByRole("link", { name: "Track my whole day" }).first().click(SLOW);
  await expect(page.getByRole("heading", { name: "Track my whole day" })).toBeVisible(SLOW);
  await page.getByRole("button", { name: "Start my day" }).click(SLOW);
  for (let i = 1; i <= 4; i++) { await page.waitForTimeout(3200); await move(page, LAT + i * STEP); }
  await expect(page.getByRole("button", { name: "Switch horse" })).toHaveCount(0);
  await page.getByRole("button", { name: "Finish" }).click();
  await page.getByLabel("Name it (optional)").fill("Colts and chores");
  await shot(page, info, "track-save-day");
  await page.getByRole("button", { name: "Save and sort it" }).click();
  await expect(page).toHaveURL(/\/ride\/day\/[0-9a-f-]{36}$/, SLOW);
  const [t] = await sql<{ label: string; tracker: string; n: number }>(`select label, tracker, jsonb_array_length(route -> 'coordinates') n from horsegpt.ride_tracks where user_id = $1`, [uid]);
  expect(t).toMatchObject({ label: "Colts and chores", tracker: "person" });
  expect(t!.n).toBeGreaterThan(3);
});

test("standing still asks if the ride is over, and ending it uses the time you stopped", async ({ page }, info) => {
  const { uid } = await rider(page, "still");
  await setting("ride_stop_ask_seconds", 15);
  try {
    await page.waitForTimeout(31_000); // the app keeps Admin's numbers for up to 30 seconds
    await page.goto("/ride/track");
    await start(page);
    await rideOn(page, 0, 3);
    await expect(page.getByText(/You stopped moving at/)).toBeVisible({ timeout: 40_000 });
    await checkA11y(page, "stop-ask");
    await shot(page, info, "track-stop-ask");
    await page.getByRole("button", { name: "Still riding" }).click();
    await expect(page.getByText(/You stopped moving at/)).toHaveCount(0);
    await expect(page.getByText(/You stopped moving at/)).toBeVisible({ timeout: 40_000 });
    await page.getByRole("button", { name: /^End it at/ }).click();
    await expect(page.getByRole("heading", { name: "Save this ride" })).toBeVisible();
    await expect(page.getByText(/^0:0\d riding/)).toBeVisible();
    expect((await sql(`select 1 from horsegpt.training_logs where rider_id = $1`, [uid])).length).toBe(0);
  } finally { await setting("ride_stop_ask_seconds", 120); }
});

test("a live link opens for someone with no account, moves, and closes when the rider turns it off", async ({ page, browser }, info) => {
  const { email, uid } = await rider(page, "livelink");
  await addHorse(email, "Juniper");
  await page.goto("/ride/track");
  await start(page);
  await page.getByRole("button", { name: "Make a live link" }).click();
  await expect(page.getByText("Your live link is on")).toBeVisible(SLOW);
  const [k] = await sql<{ token: string }>(`select token from horsegpt.ride_live_links where user_id = $1`, [uid]);
  await expect.poll(async () => (await sql<{ lat: number | null }>(`select lat from horsegpt.ride_live_links where user_id = $1`, [uid]))[0]!.lat, { timeout: 40_000 }).toBeCloseTo(LAT, 3);
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(`/live/${k!.token}`);
  await expect(guest.getByRole("heading", { name: "Casey R. is riding" })).toBeVisible(SLOW);
  await expect(guest.getByText("On Juniper.")).toBeVisible();
  await expect(guest.getByRole("link", { name: "Open in maps" })).toHaveAttribute("href", /40\.2/);
  await expect(guest.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  await checkA11y(guest, "live");
  await shot(guest, info, "live-link");
  await page.getByRole("button", { name: "Turn it off" }).click();
  await expect(page.getByText("The link is off.")).toBeVisible(SLOW);
  await guest.reload();
  await expect(guest.getByRole("heading", { name: "This link isn’t showing a ride" })).toBeVisible(SLOW);
  await guest.goto("/live/abc");
  await expect(guest.getByRole("heading", { name: "This link isn’t showing a ride" })).toBeVisible(SLOW);
  await guest.context().close();
});

test("a rider under 18 can start a check-in for their linked parent alone, and give themselves more time", async ({ page, browser }, info) => {
  await signIn(page, SEED_TEEN, "/ride/safety");
  await expect(page.getByRole("heading", { name: "Safety check-in" })).toBeVisible(SLOW);
  await page.getByRole("button", { name: "Start check-in" }).click(SLOW);
  await expect(page.getByText("Check-in is on.")).toBeVisible(SLOW);
  const before = await page.getByText(/Back by/).first().textContent();
  await page.getByRole("button", { name: "1 more hour" }).click();
  await expect(page.getByText("Your new time is set.")).toBeVisible(SLOW);
  await expect(page.getByText(/Back by/).first()).not.toHaveText(before!, SLOW);
  await checkA11y(page, "safety-more-time");
  await shot(page, info, "safety-more-time");
  const parent = await (await browser.newContext()).newPage();
  await signIn(parent, SEED_PARENT, "/ride/safety");
  await expect(parent.getByRole("list", { name: "Rides I'm watching" })).toContainText(`${SEED_TEEN.first}`, SLOW);
  await parent.context().close();
  await page.getByRole("button", { name: "I'm back safe" }).click();
  await expect(page.getByRole("heading", { name: "Start a check-in" })).toBeVisible(SLOW);
});
