// Riding places through the screen: sort a whole day, mark barrels and find a run, save a drill, routes and trail reports.
import { expect, test, type Page } from "@playwright/test";
import { signUpMember, sql } from "./helpers";
import { addHorse, checkA11y, shot, userId } from "./wave6-ride-helpers";

test.describe.configure({ mode: "serial", timeout: 420_000 });

const LAT = 40.1, LNG = -111.2;
const KY = 111_320, KX = KY * Math.cos((LAT * Math.PI) / 180);
type Pt = [number, number, number];
const spot = (x: number, y: number) => ({ latitude: LAT + y / KY, longitude: LNG + x / KX });
const SLOW = { timeout: 90_000 };

/** One point a second along the corners, at a speed in metres a second. */
function walk(out: Pt[], corners: [number, number][], mps: number, t0 = 0) {
  let t = out.length ? out[out.length - 1]![2] : t0;
  let [x, y] = corners[0]!, left = mps;
  if (!out.length) out.push([spot(x, y).longitude, spot(x, y).latitude, t]);
  for (const [bx, by] of corners.slice(1)) {
    for (let d = Math.hypot(bx - x, by - y); d >= left; d = Math.hypot(bx - x, by - y)) {
      x += ((bx - x) * left) / d; y += ((by - y) * left) / d; left = mps;
      out.push([spot(x, y).longitude, spot(x, y).latitude, (t += 1000)]);
    }
    left -= Math.hypot(bx - x, by - y); x = bx; y = by;
  }
  return out;
}
const arc = (cx: number, cy: number, r: number, from: number, to: number, steps = 60): [number, number][] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });

async function seedRide(uid: string, animal: string | null, pts: Pt[]) {
  const [r] = await sql<{ id: string }>(
    `insert into horsegpt.training_logs (rider_id, animal_id, kind, on_date, minutes, source, distance_m, route, visibility)
     values ($1, $2, 'ride', (now() at time zone 'America/Chicago')::date, 5, 'gps', 500, $3, 'private') returning id`,
    [uid, animal, JSON.stringify({ type: "LineString", coordinates: pts })]);
  return r!.id;
}

/** Keeps the phone "reporting" new positions, the way a real one does, until the message shows. */
async function standAt(page: Page, x: number, y: number, press: () => Promise<void>, done: RegExp) {
  await page.context().setGeolocation({ ...spot(x, y), accuracy: 4 });
  await press();
  await expect(async () => {
    await page.context().setGeolocation({ ...spot(x, y), accuracy: 4 });
    await expect(page.getByText(done).first()).toBeVisible({ timeout: 300 });
  }).toPass({ timeout: 90_000, intervals: [400] });
}

async function member(page: Page, tag: string) {
  const email = await signUpMember(page, tag);
  await page.context().grantPermissions(["geolocation"]);
  return { email, uid: await userId(email) };
}

test("sort a whole day into rides, then give a ride its horse with one tap", async ({ page }, info) => {
  const { email, uid } = await member(page, "rideday");
  const horse = await addHorse(email, "Biscuit Test");
  const start = Date.now() - 4 * 3600_000;
  const pts = walk([], [[0, 0], [600, 0]], 2, start);
  const last = pts[pts.length - 1]!;
  pts.push([last[0], last[1], last[2] + 20 * 60_000]); // twenty minutes with no signal
  walk(pts, [[600, 0], [600, 500]], 2);
  const [track] = await sql<{ id: string }>(
    `insert into horsegpt.ride_tracks (user_id, started_at, ended_at, route) values ($1, $2, $3, $4) returning id`,
    [uid, new Date(start).toISOString(), new Date(pts[pts.length - 1]![2]).toISOString(), JSON.stringify({ type: "LineString", coordinates: pts })]);

  await page.goto("/ride/day");
  await expect(page.getByRole("link", { name: "Track my whole day" }).first()).toHaveAttribute("href", "/ride/track?day=1", SLOW);
  await page.getByRole("link", { name: /Still to sort/ }).click();
  const blocks = page.getByRole("list", { name: "Blocks in this track" }).getByRole("listitem");
  await expect(blocks).toHaveCount(2, SLOW);
  await blocks.nth(0).getByLabel("Horse for block 1").selectOption(horse);
  await blocks.nth(0).getByLabel("How block 1 went").selectOption("4");
  await blocks.nth(1).getByLabel("Kind of day for block 2").selectOption("trail");
  await checkA11y(page, "sort track");
  await shot(page, info, "day-sort");
  await page.getByRole("button", { name: "Save 2 rides" }).click();
  await expect(page.getByText("Sorted. ")).toBeVisible(SLOW);

  const rides = await sql<{ animal_id: string | null; how_it_went: number | null; day_type: string; distance_m: string }>(
    `select animal_id, how_it_went, day_type, distance_m from horsegpt.training_logs where track_id = $1 order by started_at`, [track!.id]);
  expect(rides).toHaveLength(2);
  expect(rides[0]).toMatchObject({ animal_id: horse, how_it_went: 4 });
  expect(rides[1]).toMatchObject({ animal_id: null, day_type: "trail" });
  expect(Number(rides[1]!.distance_m)).toBeGreaterThan(450);
  expect((await sql<{ done: boolean }>(`select done from horsegpt.ride_tracks where id = $1`, [track!.id]))[0]!.done).toBe(true);

  await page.goto("/ride/day");
  await page.getByRole("list", { name: "Rides with no horse" }).getByRole("button", { name: "Biscuit Test" }).click();
  await expect(page.getByText("None. Every ride has its horse.")).toBeVisible(SLOW);
  const [n] = await sql<{ n: string }>(`select count(*) n from horsegpt.training_logs where track_id = $1 and animal_id = $2`, [track!.id, horse]);
  expect(Number(n!.n)).toBe(2);
});

test("mark barrels by standing at them, find a run, and name a drill", async ({ page }, info) => {
  const { email, uid } = await member(page, "ridearena");
  const horse = await addHorse(email, "Pepper Test");

  await page.goto("/ride/arena");
  await page.getByLabel("Place name").fill("Practice pen");
  await page.getByLabel("Pattern").selectOption("cloverleaf");
  await standAt(page, 10, 0, () => page.getByRole("button", { name: "Save this spot" }).click(), /Practice pen saved/);
  const [place] = await sql<{ id: string }>(`select id from horsegpt.ride_places where user_id = $1`, [uid]);

  await page.goto(`/ride/arena/${place!.id}`);
  for (const [i, [x, y]] of ([[0, 0], [27, 0], [13.5, 29]] as const).entries()) {
    await expect(page.getByLabel("Marker name")).toHaveValue(`Barrel ${i + 1}`, SLOW);
    await standAt(page, x, y, () => page.getByRole("button", { name: "Mark where I am standing" }).click(), new RegExp(`Barrel ${i + 1} marked`));
  }
  const marks = await sql<{ name: string; samples: number }>(`select name, samples from horsegpt.ride_markers where place_id = $1 order by seq`, [place!.id]);
  expect(marks.map((m) => m.name)).toEqual(["Barrel 1", "Barrel 2", "Barrel 3"]);
  expect(marks[0]!.samples).toBe(10);

  const run = walk([], [[13.5, -30], ...arc(0, 0, 3, -60, 300), ...arc(27, 0, 3, 240, -120), ...arc(13.5, 29, 3, 250, -30), [13.5, -30]], 6, Date.now() - 3600_000);
  const log = await seedRide(uid, horse, run);
  await page.reload();
  await page.getByRole("button", { name: "Look for runs" }).click();
  await expect(page.getByText("Found 1 run.")).toBeVisible(SLOW);
  await page.getByRole("button", { name: "That's a run" }).click();
  await expect(page.getByRole("heading", { name: "Best run" })).toBeVisible(SLOW);
  const [saved] = await sql<{ confirmed: boolean; seconds: string; log_id: string }>(`select confirmed, seconds, log_id from horsegpt.ride_runs where place_id = $1`, [place!.id]);
  expect(saved).toMatchObject({ confirmed: true, log_id: log });
  expect(Number(saved!.seconds)).toBeGreaterThan(10);
  await checkA11y(page, "arena place");
  await shot(page, info, "arena");

  const circle = walk([], arc(100, 100, 12, 0, 400, 90), 4, Date.now() - 1800_000);
  const loop = await seedRide(uid, horse, circle);
  await page.goto("/ride/drills");
  await page.getByRole("button", { name: "Save drill" }).first().click({ timeout: 90_000 });
  await expect(page.getByText("Saved as ").first()).toBeVisible(SLOW);
  expect((await sql<{ drill: string }>(`select drill from horsegpt.ride_runs where log_id = $1 and place_id is null`, [loop]))[0]?.drill).toBeTruthy();
  await expect(page.getByRole("list", { name: "How often each drill was done" })).toContainText("Pepper Test");
  await page.getByLabel("Name of your drill").fill("Cone weave");
  await page.getByRole("button", { name: "Add to my drills" }).click();
  await expect(page.getByText("Cone weave is on your drill list.")).toBeVisible(SLOW);
  expect(await sql(`select 1 from horsegpt.ride_lists where user_id = $1 and list = 'drill'`, [uid])).toHaveLength(1);
  await checkA11y(page, "drills");
});

test("save routes, file a trail warning and see it on the route", async ({ page }, info) => {
  const { uid } = await member(page, "rideroute");
  // A spot of this run's own, so reports from other runs don't show on it.
  const off = 2000 + Math.floor(Math.random() * 500_000);
  await seedRide(uid, null, walk([], [[off, 0], [off + 400, 0]], 2, Date.now() - 3600_000));

  await page.goto("/ride/routes");
  await page.getByLabel("Route name").fill("Creek loop test");
  await page.getByRole("button", { name: "Save route from ride" }).click();
  await expect(page.getByText("Creek loop test saved.")).toBeVisible(SLOW);
  const [route] = await sql<{ id: string; distance_m: string }>(`select id, distance_m from horsegpt.ride_routes where user_id = $1`, [uid]);
  expect(Number(route!.distance_m)).toBeGreaterThan(380);

  // Drawn by tapping only: the name is already filled in.
  await page.context().setGeolocation({ ...spot(off, 100), accuracy: 4 });
  await page.getByRole("button", { name: "Draw a route on a map" }).click();
  await page.getByRole("button", { name: "Add where I am" }).click();
  await expect(page.getByRole("list", { name: "Points in your route" }).getByRole("listitem")).toHaveCount(1, SLOW);
  await page.context().setGeolocation({ ...spot(off + 200, 100), accuracy: 4 });
  await page.getByRole("button", { name: "Add where I am" }).click();
  await expect(page.getByRole("list", { name: "Points in your route" }).getByRole("listitem")).toHaveCount(2);
  await page.getByRole("button", { name: "Save drawn route" }).click();
  await expect(page.getByText(/Saved\. Route drawn [^.]* saved\./)).toBeVisible(SLOW);
  expect(await sql(`select 1 from horsegpt.ride_routes where user_id = $1`, [uid])).toHaveLength(2);

  await page.goto("/ride/trails");
  await page.getByLabel("Place name").fill("Low water test crossing");
  await page.getByLabel(/Water crossing high/).check();
  await page.context().setGeolocation({ ...spot(off + 200, 0), accuracy: 4 });
  await page.getByRole("button", { name: "Use my position" }).click();
  await expect(page.getByText("Position added.")).toBeVisible();
  await page.getByRole("button", { name: "Share report" }).click();
  await expect(page.getByText("Report shared with members.")).toBeVisible(SLOW);
  const [report] = await sql<{ words: string[] }>(`select words from horsegpt.trail_reports where user_id = $1`, [uid]);
  expect(report!.words).toEqual(["water_high"]);
  await checkA11y(page, "trails");

  await page.goto(`/ride/routes/${route!.id}`);
  await expect(page.getByRole("note", { name: "Trail warnings" })).toContainText("Low water test crossing", SLOW);
  await expect(page.getByRole("link", { name: "Follow this route" })).toHaveAttribute("href", `/ride/track?route=${route!.id}`);
  await checkA11y(page, "route");
  await shot(page, info, "route");

  await page.goto("/ride/trails");
  const mine = page.getByRole("list", { name: "Trail reports" }).getByRole("listitem").filter({ hasText: "Low water test crossing" }).first();
  await mine.getByRole("button", { name: "Remove my report" }).click();
  await mine.getByRole("button", { name: "Tap again to remove" }).click();
  await expect.poll(async () => (await sql(`select 1 from horsegpt.trail_reports where user_id = $1`, [uid])).length, SLOW).toBe(0);
});
