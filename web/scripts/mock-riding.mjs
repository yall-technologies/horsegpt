// Dev/test stand-ins for the riding tools (group d). Never used in production.
// 1. Sample rows for scripts/mock-supabase.mjs (screenshots only): goals, arena layouts, lesson horses, settings.
// 2. A stand-in for api.weather.gov and the place search, used by mock-supabase.mjs (screenshots) and
//    mock-services.mjs (CI click-through tests): point WEATHER_API_BASE at <mock>/weather and GEOCODE_API_BASE at <mock>/geo.
//    GET <mock>/__weather?mode=normal|hot|humid|cold|down switches the weather. Warnings: mode=warning (one), manywarnings (more than a
//    screen shows, the first one long), badwarnings (an answer that can't be read), forecastdown (no forecast, one warning).
//    The app keeps answers for some minutes, and each point has its own grid here, so a test that switches the mode uses its own point.
import { randomUUID } from "node:crypto";

const TZ = "America/Chicago";
const ymd = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const TODAY = ymd(new Date());
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const RIO = "11111111-1111-4111-8111-000000000002", PEPPER = "11111111-1111-4111-8111-000000000003",
  TUFF = "11111111-1111-4111-8111-000000000004", BLUE = "11111111-1111-4111-8111-000000000005";
export const RIDING_TABLES = ["member_settings", "goals", "goal_logs", "arena_layouts", "horse_limits", "horse_uses"];

export function ridingTables(userId, mode = "normal") {
  const t = Object.fromEntries(RIDING_TABLES.map((k) => [k, []]));
  if (mode === "empty") return t;
  const now = new Date().toISOString();
  t.member_settings.push({ user_id: userId, weight_unit: "lb", height_unit: "hh", distance_unit: "mi", temp_unit: "F", barn_label: "Sample Town, TX", barn_lat: 32.7593, barn_lon: -97.7973, created_at: now, updated_at: now });
  const goal = (title, target, period, counts, source, startsOn, animal = null) => {
    const id = randomUUID();
    t.goals.push({ id, user_id: userId, title, target, period, counts, source, animal_id: animal, starts_on: startsOn, ends_on: null, archived_at: null, created_at: `${startsOn}T12:00:00Z` });
    return id;
  };
  const log = (goal_id, on_date, amount = 1, note = null) => t.goal_logs.push({ id: randomUUID(), goal_id, user_id: userId, on_date, amount, note, created_at: `${on_date}T18:00:00Z` });
  const g1 = goal("Ride 5 days a week", 5, "week", "days", "manual", addDays(TODAY, -60));
  for (let w = 1; w <= 4; w++) for (let d = 0; d < 5; d++) log(g1, addDays(TODAY, -7 * w - d));
  log(g1, addDays(TODAY, -1)); log(g1, addDays(TODAY, -2));
  const g2 = goal("Haul to 10 rodeos", 10, "year", "times", "manual", `${TODAY.slice(0, 4)}-01-01`);
  for (const [d, n] of [[-200, 1], [-150, 2], [-90, 1], [-40, 1], [-12, 1], [-5, 1]]) log(g2, addDays(TODAY, d), n, "Sample rodeo");
  goal("Lesson rides on Pepper, 3 a week", 3, "week", "times", "rides", addDays(TODAY, -30), PEPPER);

  const lay = (name, kind, width, length, elements, daysAgo) => t.arena_layouts.push({ id: randomUUID(), user_id: userId, name, kind, unit: "ft", width, length, stride: 12, elements, created_at: now, updated_at: new Date(Date.now() - daysAgo * 86400000).toISOString() });
  lay("Home arena cloverleaf", "barrels", 150, 250, [
    { id: "start", type: "start", x: 75, y: 230, rot: 0 }, { id: "b1", type: "barrel", x: 120, y: 170, rot: 0 },
    { id: "b2", type: "barrel", x: 30, y: 170, rot: 0 }, { id: "b3", type: "barrel", x: 75, y: 75.1, rot: 0 }], 1);
  lay("Grid and pole work", "poles", 100, 200, [
    { id: "p1", type: "pole", x: 50, y: 60, rot: 0 }, { id: "p2", type: "pole", x: 50, y: 69, rot: 0 }, { id: "p3", type: "pole", x: 50, y: 78, rot: 0 },
    { id: "c1", type: "cone", x: 20, y: 150, rot: 0 }, { id: "c2", type: "cone", x: 80, y: 150, rot: 0 }], 4);

  const lim = (animal_id, d, md, w, mw, note = null) => t.horse_limits.push({ animal_id, user_id: userId, max_rides_day: d, max_minutes_day: md, max_rides_week: w, max_minutes_week: mw, note, created_at: now, updated_at: now });
  lim(PEPPER, 3, 120, 12, null, "Walk-trot riders only");
  lim(TUFF, 2, 90, 8, null);
  lim(BLUE, 3, null, 10, null);
  lim(RIO, 2, 60, 6, null, "Coming back from a bruise: flat work");
  const rideLog = (animal_id, on, minutes, rider, kind = "lesson") => t.horse_uses.push({ id: randomUUID(), animal_id, user_id: userId, used_on: on, kind, minutes, rider, note: null, created_at: `${on}T${String(10 + t.horse_uses.length % 8).padStart(2, "0")}:00:00Z` });
  rideLog(PEPPER, TODAY, 45, "Beginner group"); rideLog(PEPPER, TODAY, 45, "Sample Rider");
  rideLog(TUFF, TODAY, 45, "Intermediate group"); rideLog(TUFF, TODAY, 60, "Sample Rider"); rideLog(TUFF, TODAY, 30, "Camp kids");
  rideLog(RIO, TODAY, 30, "Sample Rider", "ride");
  for (let d = 1; d <= 6; d++) { rideLog(PEPPER, addDays(TODAY, -d), 45, "Beginner group"); if (d % 2) rideLog(BLUE, addDays(TODAY, -d), 60, "Sample Rider", "training"); }
  return t;
}

/** PostgREST upsert (on_conflict) for the mock: replace the row with the same key. Returns null if not an upsert. */
export function upsert(rows, url, body) {
  const key = url.searchParams.get("on_conflict");
  if (!key) return null;
  const out = [];
  for (const r of Array.isArray(body) ? body : [body]) {
    const hit = rows.find((x) => String(x[key]) === String(r[key]));
    if (hit) { Object.assign(hit, r, { updated_at: new Date().toISOString() }); out.push(hit); }
    else { const row = { id: randomUUID(), created_at: new Date().toISOString(), ...r }; rows.push(row); out.push(row); }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Weather and place-search stand-in
// ---------------------------------------------------------------------------
let weatherMode = "normal";
const PROFILES = {
  normal: { now: [41, 62, "10 mph", "Partly Cloudy"], days: [[52, 33, 10, "Sunny"], [58, 40, 70, "Rain Likely"], [49, 30, 60, "Chance Showers"]] },
  hot: { now: [97, 58, "5 mph", "Sunny"], days: [[101, 78, 0, "Sunny"], [99, 77, 10, "Mostly Sunny"], [96, 75, 20, "Slight Chance Thunderstorms"]] },
  // Under 90 on the thermometer, well over it with the humidity.
  humid: { now: [84, 85, "5 mph", "Partly Sunny"], days: [[86, 74, 20, "Partly Sunny"], [87, 74, 20, "Partly Sunny"], [86, 73, 20, "Partly Sunny"]] },
  cold: { now: [14, 70, "20 mph", "Cloudy"], days: [[22, 4, 20, "Mostly Cloudy"], [28, 12, 10, "Sunny"], [35, 20, 0, "Sunny"]] },
};
const STORM = { event: "Severe Thunderstorm Warning", severity: "Severe", status: "Actual",
  headline: "Severe Thunderstorm Warning for Sample County until 6 PM", instruction: "Move to a sturdy building. Stay away from windows." };
const LONG = { ...STORM, event: "Tornado Warning", headline: "Tornado Warning for Sample County until 5 PM", instruction: "Take cover now in a sturdy building, away from windows. ".repeat(20) };
const MANY = [LONG, STORM, ...["Flood Watch", "Wind Advisory", "Heat Advisory", "Dense Fog Advisory", "Air Quality Alert"].map((event) => ({ event, severity: "Moderate", status: "Actual", headline: `${event} for Sample County until tonight`, instruction: null }))];
const WARNINGS = { warning: [STORM], forecastdown: [STORM], manywarnings: MANY };
const iso = (day, h) => `${day}T${String(h).padStart(2, "0")}:00:00-06:00`;

/** Answers for /weather/* and /geo/*, or undefined when the path isn't ours. Returns [status, body]. */
export function weatherRoute(url, base) {
  if (url.pathname === "/__weather") { weatherMode = url.searchParams.get("mode") ?? "normal"; return [200, { weatherMode }]; }
  if (url.pathname.startsWith("/geo/search")) {
    const q = (url.searchParams.get("postalcode") ?? url.searchParams.get("q") ?? "").toLowerCase();
    if (!q || q.includes("nowhere")) return [200, []];
    if (weatherMode === "geodown") return [503, { error: "down" }];
    return [200, [{ lat: "32.7593", lon: "-97.7973", display_name: "Sample Town, Parker County, Texas, United States", address: { town: "Sample Town", state: "Texas", postcode: "76086" } }]];
  }
  if (!url.pathname.startsWith("/weather/")) return undefined;
  if (weatherMode === "down") return [503, { title: "Service Unavailable" }];
  const path = url.pathname.slice("/weather".length);
  if (path === "/alerts/active") {
    if (weatherMode === "badwarnings") return [200, { title: "Something else" }];
    return [200, { features: (WARNINGS[weatherMode] ?? []).map((properties, i) => ({ id: i ? `sample-alert-${i}` : "sample-alert", properties })) }];
  }
  if (weatherMode === "forecastdown") return [503, { title: "Service Unavailable" }];
  const m = /^\/points\/(-?[\d.]+),(-?[\d.]+)$/.exec(path);
  if (m) {
    const lat = Number(m[1]), lon = Number(m[2]);
    if (lat < 18 || lat > 72 || lon > -60) return [404, { title: "Data Unavailable For Requested Point", status: 404 }];
    const grid = `${base}/weather/gridpoints/FWD/${m[1]},${m[2]}`;
    return [200, { properties: { forecast: `${grid}/forecast`, forecastHourly: `${grid}/forecast/hourly`,
      relativeLocation: { properties: { city: "Sample Town", state: "TX" } } } }];
  }
  const p = PROFILES[weatherMode] ?? PROFILES.normal;
  if (path.endsWith("/forecast/hourly")) {
    const [temp, rh, wind, text] = p.now;
    return [200, { properties: { periods: [{ number: 1, startTime: iso(TODAY, 9), isDaytime: true, temperature: temp, temperatureUnit: "F", relativeHumidity: { value: rh }, windSpeed: wind, shortForecast: text, icon: null }] } }];
  }
  if (path.endsWith("/forecast")) {
    const periods = [];
    const names = ["Today", ...[1, 2, 3].map((d) => new Date(`${addDays(TODAY, d)}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }))];
    const days = [[p.now[0] + 4, p.now[0] - 12, 10, p.now[3]], ...p.days];
    days.forEach(([hi, lo, rain, text], i) => {
      const day = addDays(TODAY, i);
      periods.push({ number: periods.length + 1, name: names[i], startTime: iso(day, 6), isDaytime: true, temperature: hi, temperatureUnit: "F", probabilityOfPrecipitation: { value: rain }, windSpeed: "10 mph", shortForecast: text });
      periods.push({ number: periods.length + 1, name: `${names[i]} Night`, startTime: iso(day, 18), isDaytime: false, temperature: lo, temperatureUnit: "F", probabilityOfPrecipitation: { value: rain }, windSpeed: "5 mph", shortForecast: "Clear" });
    });
    return [200, { properties: { periods } }];
  }
  return [404, { title: "Not found" }];
}
