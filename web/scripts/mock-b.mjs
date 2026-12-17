// Dev-only stand-in data for the community screens (group b: fundraisers, jobs, rescue, meet, games), for screenshots
// and local click-through runs without a Supabase. Hooked into scripts/mock-supabase.mjs (scripts/mock-b.mjs). Sample data only: no real
// people, names are "Sample ...", places are made up. Also stands in for Stripe Checkout (test mode) at /v1/checkout/*.
//   GET /__community?mode=normal|empty|fail|minor   switches the sample world
import { randomUUID } from "node:crypto";

const ME = "00000000-0000-4000-8000-000000000001";
const U = (n) => `00000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`;
const P_FARM = "22222222-0000-4000-8000-000000000001";
const P_RESCUE = "22222222-0000-4000-8000-000000000002";
const P_CLUB = "22222222-0000-4000-8000-000000000003";
const P_OTHER_RESCUE = "22222222-0000-4000-8000-000000000004";
export const EV_SOON = "33333333-0000-4000-8000-000000000001";
export const EV_NOW = "33333333-0000-4000-8000-000000000002";
export const CLS_NOW = "44444444-0000-4000-8000-000000000003";

const ago = (h) => new Date(Date.now() - h * 3600_000).toISOString();
const day = (d) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
const PEOPLE = {
  [ME]: "Sample Rider",
  [U(1)]: "Sample Trainer A.", [U(2)]: "Sample Groom B.", [U(3)]: "Sample Roper C.", [U(4)]: "Sample Eventer D.",
  [U(5)]: "Sample Breeder E.", [U(6)]: "Sample Reiner F.", [U(7)]: "S. G.", [U(8)]: "Sample Trail Rider H.", [U(9)]: "Sample Barrel Racer J.",
};
const PROFILES = {
  [P_FARM]: { name: "Cedar Draw", slug: "cedar-draw-sample", kind: "farm" },
  [P_RESCUE]: { name: "Sample Horse Rescue", slug: "sample-horse-rescue", kind: "organization" },
  [P_CLUB]: { name: "Sample Riding Club", slug: "sample-riding-club", kind: "organization" },
  [P_OTHER_RESCUE]: { name: "Second Chance Sample Rescue", slug: "second-chance-sample", kind: "organization" },
};
const MY_PAGES = [P_FARM, P_RESCUE];

function world(mode) {
  const t = {
    fundraisers: [], fundraiser_donations: [], jobs: [], job_saves: [], job_applications: [], rehoming_listings: [],
    rehoming_enquiries: [], meet_cards: [], meet_waves: [], community_fan_scores: [], fantasy_teams: [], entries: [], results: [], classes: [], events: [],
  };
  if (mode === "empty") return t;
  // Fundraisers
  const f1 = "55555555-0000-4000-8000-000000000001";
  t.fundraisers.push(
    { id: f1, profile_id: P_RESCUE, created_by: ME, title: "Winter hay for 14 rescue horses", story: "Hay prices doubled after the dry summer. We have 14 horses in our care, four of them seniors who need soaked hay cubes.\n\nEvery $25 buys about two days of hay for one horse. Thank you for helping us get through to spring grass.", goal_cents: 600000, photo_path: `${ME}/community/hay.jpg`, ends_on: day(20), thank_you: "Thank you! Every bale goes straight to the horses. We'll post photos of the hay delivery.", status: "open", created_at: ago(72) },
    { id: "55555555-0000-4000-8000-000000000002", profile_id: P_CLUB, created_by: U(4), title: "New arena footing for the club", story: "Our club arena footing is worn through. New footing makes it safer for lessons, 4-H practice and weekend schooling shows.", goal_cents: 1200000, photo_path: `${U(4)}/community/arena.jpg`, ends_on: day(45), thank_you: null, status: "open", created_at: ago(200) },
    { id: "55555555-0000-4000-8000-000000000003", profile_id: P_OTHER_RESCUE, created_by: U(5), title: "Colic surgery fund for a sample mare", story: "A sample mare came to us thin and then colicked. She's through surgery and recovering. Help us cover the vet bill.", goal_cents: 800000, photo_path: null, ends_on: day(5), thank_you: null, status: "open", created_at: ago(30) },
    { id: "55555555-0000-4000-8000-000000000004", profile_id: P_CLUB, created_by: U(4), title: "Youth show scholarships", story: "Helping young riders with entry fees for the summer series.", goal_cents: 300000, photo_path: null, ends_on: day(-10), thank_you: "Thanks to you, 12 young riders showed this summer.", status: "closed", created_at: ago(900) },
  );
  const gifts = [[f1, U(1), 5000, true, "Stay warm, everyone!"], [f1, U(2), 2500, false, null], [f1, U(3), 10000, true, "From our barn to yours"], [f1, U(8), 2500, true, null],
    ["55555555-0000-4000-8000-000000000002", U(6), 25000, true, "Can't wait to ride on it"], ["55555555-0000-4000-8000-000000000002", U(9), 5000, true, null],
    ["55555555-0000-4000-8000-000000000003", U(1), 15000, true, "Get well soon, mare"], ["55555555-0000-4000-8000-000000000004", U(2), 300000, true, null]];
  gifts.forEach(([fid, who, amt, show, msg], i) => t.fundraiser_donations.push({ id: randomUUID(), fundraiser_id: fid, donor_id: who, amount_cents: amt, show_name: show, message: msg, status: "paid", stripe_session: `cs_test_seed${i}`, created_at: ago(20 - i), paid_at: ago(20 - i) }));
  // Jobs
  const J = (n) => `66666666-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
  t.jobs.push(
    { id: J(1), poster_id: U(1), profile_id: null, kind: "working_student", role: "Working student, dressage barn", discipline: "Dressage", city: "Sample Springs", state: "KY", pay_text: "Lessons, board for one horse", housing: true, start_on: day(30), details: "Help with feeding, turnout and grooming for 20 horses. Two lessons a week and board for your own horse. Some weekend show grooming.", status: "open", created_at: ago(5) },
    { id: J(2), poster_id: U(6), profile_id: null, kind: "job", role: "Barn manager", discipline: "Reining", city: "Sample Valley", state: "TX", pay_text: "$45,000 a year", housing: true, start_on: day(14), details: "Run a 40-stall reining barn: feed program, staff of three, vet and farrier days.", status: "open", created_at: ago(26) },
    { id: J(3), poster_id: U(9), profile_id: null, kind: "job", role: "Part-time groom", discipline: "Barrel racing", city: "Sample Creek", state: "OK", pay_text: "$16 an hour", housing: false, start_on: null, details: "Mornings, five days a week. Wrapping legs and hauling experience a plus.", status: "open", created_at: ago(50) },
    { id: J(4), poster_id: U(4), profile_id: null, kind: "working_student", role: "Eventing working student", discipline: "Eventing", city: "Sample Hills", state: "VA", pay_text: "Lessons and housing", housing: true, start_on: day(60), details: "Winter in the south, summer up north. Must be safe on young horses.", status: "open", created_at: ago(80) },
    { id: J(5), poster_id: U(3), profile_id: null, kind: "job", role: "Ranch hand, cattle and colts", discipline: "Ranch riding", city: "Sample Ridge", state: "WY", pay_text: "$3,200 a month", housing: true, start_on: day(21), details: "Day work with cattle, starting colts, fixing fence.", status: "open", created_at: ago(120) },
    { id: J(6), poster_id: ME, profile_id: P_FARM, kind: "job", role: "Weekend feeder", discipline: null, city: "Weatherford", state: "TX", pay_text: "$120 a weekend", housing: false, start_on: day(7), details: "Feed and check water Saturday and Sunday, morning and evening. 12 horses.", status: "open", created_at: ago(10) },
  );
  t.job_saves.push({ user_id: ME, job_id: J(1), created_at: ago(2) }, { user_id: ME, job_id: J(4), created_at: ago(3) });
  t.job_applications.push(
    { id: randomUUID(), job_id: J(6), applicant_id: U(8), note: "I live 10 minutes away and have fed for two barns. I can start this weekend.", created_at: ago(3) },
    { id: randomUUID(), job_id: J(6), applicant_id: U(7), note: "I help at my aunt's barn every weekend and would love this.", created_at: ago(6) },
  );
  // Rescue and rehoming
  const L = (n) => `77777777-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
  t.rehoming_listings.push(
    { id: L(1), kind: "adoption", profile_id: P_RESCUE, owner_id: ME, horse_name: "Sample Biscuit", breed: "Quarter Horse", sex: "gelding", age_years: 14, height_hh: 15.1, color: "Sorrel", city: "Weatherford", state: "TX", fee_text: "$350", suited_for: "Trail riding, a confident beginner", story: "Biscuit came to us from a feedlot. He's sound, easy to catch, good for the farrier and loads in any trailer. He'd love a quiet trail home.", photo_path: `${ME}/community/biscuit.jpg`, status: "available", created_at: ago(30) },
    { id: L(2), kind: "adoption", profile_id: P_OTHER_RESCUE, owner_id: U(5), horse_name: "Sample Dottie", breed: "Appaloosa", sex: "mare", age_years: 9, height_hh: 14.3, color: "Leopard", city: "Sample Falls", state: "OK", fee_text: "$500", suited_for: "Intermediate rider", story: "Smart, forward mare. Needs a rider who will keep her busy.", photo_path: `${U(5)}/community/dottie.jpg`, status: "available", created_at: ago(60) },
    { id: L(3), kind: "rehoming", profile_id: null, owner_id: U(8), horse_name: "Sample Pepper", breed: "Welsh Pony", sex: "gelding", age_years: 22, height_hh: 12.2, color: "Gray", city: "Sample Town", state: "KS", fee_text: "Free to a good home", suited_for: "Kids' lead-line, companion", story: "Our kids outgrew him. Sweet, kid-safe, needs a senior feed.", photo_path: null, status: "pending", created_at: ago(90) },
    { id: L(4), kind: "rehoming", profile_id: null, owner_id: U(2), horse_name: "Sample Rio", breed: "Thoroughbred", sex: "gelding", age_years: 7, height_hh: 16.2, color: "Bay", city: "Sample Park", state: "KY", fee_text: "$1,000", suited_for: "Eventing or hunters, experienced rider", story: "Off the track two years. Jumping small courses, needs a job.", photo_path: `${U(2)}/community/rio.jpg`, status: "available", created_at: ago(130) },
    { id: L(5), kind: "adoption", profile_id: P_OTHER_RESCUE, owner_id: U(5), horse_name: "Sample Lady", breed: "Draft cross", sex: "mare", age_years: 18, height_hh: 16, color: "Black", city: "Sample Falls", state: "OK", fee_text: "$250", suited_for: "Companion, light riding", story: "Gentle giant.", photo_path: null, status: "adopted", created_at: ago(400) },
  );
  t.rehoming_enquiries.push({ id: randomUUID(), listing_id: L(1), sender_id: U(8), message: "Is he good on hills and with water crossings? We ride a lot of creek trails.", created_at: ago(4) });
  // Meet horse people
  const card = (u, kind, o) => ({ user_id: u, kind, headline: null, about: null, disciplines: [], city: null, state: "TX", looking_for: [], adult_confirmed_at: kind === "dating" ? ago(100) : null, visible: true, created_at: ago(100), updated_at: ago(o.h ?? 10), ...o });
  t.meet_cards.push(
    card(ME, "buddy", { headline: "Weekend trail rides and the odd barrel jackpot", about: "Two horses, a two-horse trailer and plenty of coffee. Happy to share hauling to jackpots.", disciplines: ["Trail", "Barrel racing"], city: "Weatherford", looking_for: ["riding_buddy", "hauling_partner"] }),
    card(ME, "dating", { headline: "Barrel racer, early riser", about: "Looking for someone who doesn't mind barn dates.", disciplines: ["Barrel racing"], city: "Weatherford" }),
    card(U(8), "buddy", { headline: "Trail rides most Saturdays", about: "Easygoing, gaited horse, looking for people to ride state park trails with.", disciplines: ["Trail"], city: "Sample Lake", looking_for: ["riding_buddy"], h: 2 }),
    card(U(9), "buddy", { headline: "Hauling to jackpots every other weekend", about: "Have room for one more horse in my trailer for the weekend jackpots.", disciplines: ["Barrel racing", "Pole bending"], city: "Sample Creek", looking_for: ["hauling_partner", "riding_buddy"], h: 3 }),
    card(U(6), "buddy", { headline: "New to the area, would love barn friends", about: "Moved here with my reining horse. Coffee and arena time?", disciplines: ["Reining"], city: "Sample Valley", looking_for: ["barn_friend"], h: 5 }),
    card(U(7), "buddy", { headline: "4-H rider looking for practice buddies", about: null, disciplines: ["Pole bending"], city: null, looking_for: ["riding_buddy"], h: 8 }),
    card(U(4), "buddy", { headline: "Cross-country schooling partner wanted", about: "Safer with two. Weekday mornings.", disciplines: ["Eventing"], city: "Sample Hills", state: "VA", looking_for: ["riding_buddy"], h: 9 }),
    card(U(3), "dating", { headline: "Team roper, loves a good sunset ride", about: "Ranch life, two dogs, five horses.", disciplines: ["Roping"], city: "Sample Ridge", h: 4 }),
    card(U(6), "dating", { headline: "Reiner who also cooks", about: "Looking for someone to share the early mornings and the long drives.", disciplines: ["Reining"], city: "Sample Valley", h: 6 }),
  );
  t.meet_waves.push(
    { from_id: U(9), to_id: ME, kind: "buddy", created_at: ago(1) },
    { from_id: U(6), to_id: ME, kind: "buddy", created_at: ago(20) }, { from_id: ME, to_id: U(6), kind: "buddy", created_at: ago(19) },
    { from_id: U(3), to_id: ME, kind: "dating", created_at: ago(5) },
  );
  // Shows: one coming up (fantasy open), one running with results (leaderboard, fan judging)
  t.events.push(
    { id: EV_SOON, name: "Sample Winter Classic", starts_on: day(5), ends_on: day(7), city: "Sample Valley", state: "TX", status: "published" },
    { id: EV_NOW, name: "Sample Fall Reining Derby", starts_on: day(-1), ends_on: day(1), city: "Sample Park", state: "OK", status: "results_in" },
  );
  t.classes.push(
    { id: "44444444-0000-4000-8000-000000000001", event_id: EV_SOON, name: "Open barrels", discipline: "Barrel racing", sort: 1 },
    { id: "44444444-0000-4000-8000-000000000002", event_id: EV_SOON, name: "Novice reining", discipline: "Reining", sort: 2 },
    { id: CLS_NOW, event_id: EV_NOW, name: "Open reining", discipline: "Reining", sort: 1 },
    { id: "44444444-0000-4000-8000-000000000004", event_id: EV_NOW, name: "Non-pro reining", discipline: "Reining", sort: 2 },
  );
  const horses = ["SAMPLE SMART CHIC", "SAMPLE GUNNER JR", "SAMPLE WHIZ", "SAMPLE SPOOK", "SAMPLE STEP", "SAMPLE TINSEL", "SAMPLE DUN IT", "SAMPLE NIC", "SAMPLE MAGNUM", "SAMPLE ROOSTER"];
  const riders = ["S. R.", "Sample Trainer A.", "Sample Reiner F.", "S. B.", "Sample Rider K.", "S. M.", "Sample Rider L.", "S. P.", "Sample Rider N.", "S. T."];
  const top3 = [4, 2, 0, 1, 6, 0, 3, 0, 1, 0];
  t.classes.forEach((c, ci) => {
    for (let i = 0; i < (ci % 2 === 0 ? 8 : 5); i++) {
      const k = (i + ci * 3) % horses.length;
      t.entries.push({ id: `88888888-0000-4000-8000-${String(ci).padStart(4, "0")}${String(i).padStart(8, "0")}`, event_id: c.event_id, class_id: c.id, horse_name: horses[k], rider: riders[k], draw_position: i + 1, top3: top3[k] });
    }
  });
  const nowRuns = t.entries.filter((e) => e.class_id === CLS_NOW);
  const off = [[73.5, 1], [71, 4], [72.5, 2], [70, 5], [72, 3], [68.5, 7], [69.5, 6], [null, null, "DQ"]];
  nowRuns.forEach((e, i) => t.results.push({ entry_id: e.id, class_id: CLS_NOW, event_id: EV_NOW, go_round: 1, score: off[i][0], place: off[i][1], no_time_code: off[i][2] ?? null }));
  const mine = [73, 71.5, 72, 70, 72.5, 69, 70];
  nowRuns.slice(0, 7).forEach((e, i) => t.community_fan_scores.push({ user_id: ME, class_id: CLS_NOW, entry_id: e.id, score: mine[i] }));
  nowRuns.slice(0, 7).forEach((e, i) => t.community_fan_scores.push({ user_id: U(1), class_id: CLS_NOW, entry_id: e.id, score: mine[i] + 0.5 }));
  const nowAll = t.entries.filter((e) => e.event_id === EV_NOW).map((e) => e.id);
  t.fantasy_teams.push(
    { user_id: ME, event_id: EV_NOW, picks: [nowAll[0], nowAll[2], nowAll[4]], cost: 70 },
    { user_id: U(1), event_id: EV_NOW, picks: [nowAll[0], nowAll[1], nowAll[3], nowAll[9]], cost: 80 },
    { user_id: U(9), event_id: EV_NOW, picks: [nowAll[2], nowAll[5], nowAll[6]], cost: 55 },
    { user_id: U(6), event_id: EV_NOW, picks: [nowAll[4], nowAll[7], nowAll[8], nowAll[10]], cost: 60 },
  );
  // non-pro results too
  t.entries.filter((e) => e.class_id === "44444444-0000-4000-8000-000000000004").forEach((e, i) => t.results.push({ entry_id: e.id, class_id: e.class_id, event_id: EV_NOW, go_round: 1, score: 70 - i, place: i + 1, no_time_code: null }));
  return t;
}

let mode = "normal";
let T = world(mode);
const checkouts = new Map();

const costOf = (top3) => 10 + 5 * Math.min(Math.max(top3 ?? 0, 0), 6);
const name = (u) => PEOPLE[u] ?? "Sample Member";
const withProfile = (r) => ({ ...r, profile: r.profile_id ? { ...PROFILES[r.profile_id] } : null });
const unq = (v) => v.replace(/^"|"$/g, "");

function test(row, key, expr) {
  const val = row[key];
  const i = expr.indexOf(".");
  const op = expr.slice(0, i);
  const arg = expr.slice(i + 1);
  switch (op) {
    case "eq": return String(val) === unq(arg);
    case "neq": return String(val) !== unq(arg);
    case "is": return arg === "null" ? val == null : String(val) === arg;
    case "in": return arg.replace(/^\(|\)$/g, "").split(",").map(unq).includes(String(val));
    case "ilike": { const re = new RegExp("^" + unq(arg).split("%").map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$", "i"); return re.test(String(val ?? "")); }
    default: return true;
  }
}
const SKIP = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);
function filter(rows, params) {
  let out = rows.filter((r) => [...params.entries()].every(([k, v]) => SKIP.has(k) || test(r, k, v)));
  const order = params.get("order");
  if (order) {
    const keys = order.split(",").map((s) => s.split("."));
    out = [...out].sort((a, b) => { for (const [k, dir] of keys) { const x = a[k] ?? "", y = b[k] ?? ""; if (x < y) return dir === "desc" ? 1 : -1; if (x > y) return dir === "desc" ? -1 : 1; } return 0; });
  }
  const limit = Number(params.get("limit"));
  return limit ? out.slice(0, limit) : out;
}
const KEYS = { job_saves: ["user_id", "job_id"], meet_cards: ["user_id", "kind"], community_fan_scores: ["user_id", "entry_id"], fantasy_teams: ["user_id", "event_id"] };
const DEFAULTS = {
  fundraisers: () => ({ id: randomUUID(), created_by: ME, status: "open", photo_path: null, thank_you: null, ends_on: null, created_at: new Date().toISOString() }),
  jobs: () => ({ id: randomUUID(), poster_id: ME, status: "open", created_at: new Date().toISOString() }),
  rehoming_listings: () => ({ id: randomUUID(), owner_id: ME, status: "available", created_at: new Date().toISOString() }),
  meet_cards: () => ({ user_id: ME, disciplines: [], looking_for: [], visible: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }),
  job_saves: () => ({ user_id: ME, created_at: new Date().toISOString() }),
  community_fan_scores: () => ({ user_id: ME }),
};
const OWN = { fundraisers: (r) => MY_PAGES.includes(r.profile_id), jobs: (r) => r.poster_id === ME, rehoming_listings: (r) => r.owner_id === ME || MY_PAGES.includes(r.profile_id),
  meet_cards: (r) => r.user_id === ME, job_saves: (r) => r.user_id === ME, community_fan_scores: (r) => r.user_id === ME, job_applications: (r) => r.applicant_id === ME,
  rehoming_enquiries: (r) => r.sender_id === ME, fundraiser_donations: (r) => r.donor_id === ME };
const VISIBLE = { meet_cards: (r) => r.user_id === ME, community_fan_scores: (r) => r.user_id === ME, fantasy_teams: (r) => r.user_id === ME, job_saves: (r) => r.user_id === ME,
  fundraiser_donations: (r) => r.donor_id === ME || MY_PAGES.includes(T.fundraisers.find((f) => f.id === r.fundraiser_id)?.profile_id) };

function rest(req, table, url, body) {
  const rows = T[table];
  const visible = VISIBLE[table] ? rows.filter(VISIBLE[table]) : rows;
  const embed = (r) => (String(url.searchParams.get("select") ?? "").includes("profiles(") ? withProfile(r) : r);
  if (req.method === "GET") return [200, filter(visible, url.searchParams).map(embed)];
  if (req.method === "POST") {
    const list = (Array.isArray(body) ? body : [body]).map((r) => ({ ...(DEFAULTS[table]?.() ?? {}), ...r }));
    for (const r of list) {
      const k = KEYS[table];
      const i = k ? rows.findIndex((x) => k.every((c) => x[c] === r[c])) : -1;
      if (i >= 0) { if (!String(req.headers.prefer ?? "").includes("ignore-duplicates")) Object.assign(rows[i], r, { updated_at: new Date().toISOString() }); }
      else rows.push(r);
    }
    return [201, list.map(embed)];
  }
  if (req.method === "PATCH") {
    const hit = filter(rows, url.searchParams).filter(OWN[table] ?? (() => true));
    for (const r of hit) Object.assign(r, body);
    return [200, hit];
  }
  if (req.method === "DELETE") {
    const hit = new Set(filter(rows, url.searchParams).filter(OWN[table] ?? (() => true)));
    T[table] = rows.filter((r) => !hit.has(r));
    return [200, [...hit]];
  }
  return [405, { message: "not here" }];
}

const err = (message) => ({ __error: message });
const progress = (id) => {
  const paid = T.fundraiser_donations.filter((d) => d.fundraiser_id === id && d.status === "paid");
  return { fundraiser_id: id, raised_cents: paid.reduce((s, d) => s + d.amount_cents, 0), donors: new Set(paid.map((d) => d.donor_id)).size };
};
const cardOf = (u, kind) => T.meet_cards.find((c) => c.user_id === u && c.kind === kind && c.visible);
const waved = (a, b, k) => T.meet_waves.some((w) => w.from_id === a && w.to_id === b && w.kind === k);
const allowed = (u, k) => u !== ME && cardOf(u, k) && (k === "buddy" || (mode !== "minor" && cardOf(ME, "dating")));
const entryInfo = (e) => ({ entry_id: e.id, horse_name: e.horse_name, rider: e.rider });

function rpc(fn, b) {
  switch (fn) {
    case "fundraiser_progress": return (b.p_ids ?? []).map(progress);
    case "fundraiser_donors": return T.fundraiser_donations.filter((d) => d.fundraiser_id === b.p_fundraiser && d.status === "paid")
      .sort((x, y) => y.paid_at.localeCompare(x.paid_at)).map((d) => ({ id: d.id, name: d.show_name ? name(d.donor_id) : null, amount_cents: d.amount_cents, message: d.message, paid_at: d.paid_at, mine: d.donor_id === ME }));
    case "donation_start": {
      const f = T.fundraisers.find((x) => x.id === b.p_fundraiser);
      if (!f || f.status !== "open") return err("HG_CLOSED: closed");
      const id = randomUUID();
      T.fundraiser_donations.push({ id, fundraiser_id: f.id, donor_id: ME, amount_cents: b.p_amount_cents, show_name: b.p_show_name, message: b.p_message, status: "pending", stripe_session: null, created_at: new Date().toISOString(), paid_at: null });
      return id;
    }
    case "donation_set_session": { const d = T.fundraiser_donations.find((x) => x.id === b.p_donation && x.donor_id === ME && !x.stripe_session); if (!d) return err("HG_NOT_FOUND"); d.stripe_session = b.p_session; return null; }
    case "donation_confirm": { const d = T.fundraiser_donations.find((x) => x.id === b.p_donation && x.donor_id === ME && x.stripe_session === b.p_session); if (!d) return err("HG_NOT_FOUND"); d.status = "paid"; d.paid_at = new Date().toISOString(); return d.fundraiser_id; }
    case "job_apply": {
      const j = T.jobs.find((x) => x.id === b.p_job);
      if (!j) return err("HG_NOT_FOUND"); if (j.poster_id === ME) return err("HG_OWN_ITEM"); if (j.status !== "open") return err("HG_CLOSED");
      const old = T.job_applications.find((a) => a.job_id === j.id && a.applicant_id === ME);
      if (old) old.note = b.p_note; else T.job_applications.push({ id: randomUUID(), job_id: j.id, applicant_id: ME, note: b.p_note, created_at: new Date().toISOString() });
      return randomUUID();
    }
    case "job_applicants": { const j = T.jobs.find((x) => x.id === b.p_job && x.poster_id === ME); return j ? T.job_applications.filter((a) => a.job_id === j.id).map((a) => ({ ...a, name: name(a.applicant_id) })) : []; }
    case "rehoming_enquire": {
      const l = T.rehoming_listings.find((x) => x.id === b.p_listing);
      if (!l) return err("HG_NOT_FOUND"); if (l.owner_id === ME) return err("HG_OWN_ITEM"); if (l.status === "adopted") return err("HG_CLOSED");
      const old = T.rehoming_enquiries.find((a) => a.listing_id === l.id && a.sender_id === ME);
      if (old) old.message = b.p_message; else T.rehoming_enquiries.push({ id: randomUUID(), listing_id: l.id, sender_id: ME, message: b.p_message, created_at: new Date().toISOString() });
      return randomUUID();
    }
    case "rehoming_enquiries_for": { const l = T.rehoming_listings.find((x) => x.id === b.p_listing && OWN.rehoming_listings(x)); return l ? T.rehoming_enquiries.filter((e) => e.listing_id === l.id).map((e) => ({ ...e, name: name(e.sender_id) })) : []; }
    case "is_minor_account": return mode === "minor";
    case "meet_browse": return T.meet_cards.filter((c) => c.kind === b.p_kind && c.visible && allowed(c.user_id, b.p_kind)
        && (!b.p_state || c.state === b.p_state) && (!b.p_discipline || c.disciplines.some((d) => d.toLowerCase() === b.p_discipline.toLowerCase())) && (!b.p_looking || c.looking_for.includes(b.p_looking)))
      .sort((x, y) => y.updated_at.localeCompare(x.updated_at))
      .map((c) => ({ user_id: c.user_id, name: name(c.user_id), headline: c.headline, about: c.about, disciplines: c.disciplines, city: c.city, state: c.state, looking_for: c.looking_for, i_waved: waved(ME, c.user_id, b.p_kind), waved_me: waved(c.user_id, ME, b.p_kind) }));
    case "meet_wave": if (!cardOf(ME, b.p_kind)) return err("HG_NO_CARD"); if (!allowed(b.p_to, b.p_kind)) return err("HG_NOT_FOUND");
      if (!waved(ME, b.p_to, b.p_kind)) T.meet_waves.push({ from_id: ME, to_id: b.p_to, kind: b.p_kind, created_at: new Date().toISOString() });
      return waved(b.p_to, ME, b.p_kind);
    case "meet_unwave": T.meet_waves = T.meet_waves.filter((w) => !(w.from_id === ME && w.to_id === b.p_to && w.kind === b.p_kind)); return null;
    case "meet_inbox": return T.meet_waves.filter((w) => w.to_id === ME && w.kind === b.p_kind && allowed(w.from_id, b.p_kind) && !waved(ME, w.from_id, b.p_kind))
      .map((w) => { const c = cardOf(w.from_id, b.p_kind); return { user_id: w.from_id, name: name(w.from_id), headline: c.headline, city: c.city, state: c.state, waved_at: w.created_at }; });
    case "meet_connections": return T.meet_waves.filter((w) => w.from_id === ME && w.kind === b.p_kind && waved(w.to_id, ME, b.p_kind) && allowed(w.to_id, b.p_kind))
      .map((w) => { const c = cardOf(w.to_id, b.p_kind); return { user_id: w.to_id, name: name(w.to_id), headline: c.headline, city: c.city, state: c.state, matched_at: w.created_at }; });
    case "community_events": return T.events.map((e) => ({ ...e, classes: T.classes.filter((c) => c.event_id === e.id).length, runs: T.entries.filter((n) => n.event_id === e.id).length,
      results_in: T.results.some((r) => r.event_id === e.id), my_team: T.fantasy_teams.some((t) => t.event_id === e.id && t.user_id === ME) }));
    case "fan_judge_classes": return T.classes.filter((c) => c.event_id === b.p_event).map((c) => ({ id: c.id, name: c.name, discipline: c.discipline,
      runs: T.entries.filter((e) => e.class_id === c.id).length, scored: T.community_fan_scores.filter((s) => s.class_id === c.id && s.user_id === ME).length, results_in: T.results.some((r) => r.class_id === c.id) }));
    case "fan_judge_runs": return T.entries.filter((e) => e.class_id === b.p_class).map((e) => {
      const off = T.results.find((r) => r.entry_id === e.id);
      const all = T.community_fan_scores.filter((s) => s.entry_id === e.id);
      return { ...entryInfo(e), draw: e.draw_position, my_score: T.community_fan_scores.find((s) => s.entry_id === e.id && s.user_id === ME)?.score ?? null,
        official_score: off?.score ?? null, official_place: off?.place ?? null, official_time: null, no_time_code: off?.no_time_code ?? null,
        crowd_avg: off && all.length ? Math.round((all.reduce((s, x) => s + Number(x.score), 0) / all.length) * 100) / 100 : null, crowd_n: off ? all.length : null };
    });
    case "fantasy_entries": { const team = T.fantasy_teams.find((t) => t.event_id === b.p_event && t.user_id === ME);
      return T.entries.filter((e) => e.event_id === b.p_event).map((e) => ({ ...entryInfo(e), class_name: T.classes.find((c) => c.id === e.class_id).name, top3: e.top3, cost: costOf(e.top3), picked: Boolean(team?.picks.includes(e.id)) })); }
    case "fantasy_save": {
      const ev = T.events.find((e) => e.id === b.p_event);
      if (!ev) return err("HG_NOT_FOUND"); if (ev.starts_on <= day(0)) return err("HG_LOCKED");
      const picks = b.p_picks ?? [];
      if (picks.length < 1 || picks.length > 5) return err("HG_PICKS");
      const cost = picks.reduce((s, p) => s + costOf(T.entries.find((e) => e.id === p)?.top3), 0);
      if (cost > 100) return err("HG_BUDGET");
      const old = T.fantasy_teams.find((t) => t.event_id === ev.id && t.user_id === ME);
      if (old) Object.assign(old, { picks, cost }); else T.fantasy_teams.push({ user_id: ME, event_id: ev.id, picks, cost });
      return cost;
    }
    case "fantasy_board": { const ev = T.events.find((e) => e.id === b.p_event); const started = ev && ev.starts_on <= day(0);
      return T.fantasy_teams.filter((t) => t.event_id === b.p_event && (started || t.user_id === ME)).map((t) => ({ user_id: t.user_id, name: name(t.user_id), picks: t.picks, mine: t.user_id === ME })); }
    case "fantasy_results": return T.results.filter((r) => r.event_id === b.p_event).map((r) => ({ entry_id: r.entry_id, go_round: r.go_round, place: r.place, no_time_code: r.no_time_code }));
    default: return undefined;
  }
}

// A plain placeholder picture for sample photos (no real photos in the repo).
function svg(path) {
  const hues = { hay: 38, arena: 28, biscuit: 20, dottie: 200, rio: 10 };
  const key = Object.keys(hues).find((k) => path.includes(k));
  const h = hues[key] ?? 160;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${h},45%,82%)"/><stop offset="1" stop-color="hsl(${h},35%,62%)"/></linearGradient></defs><rect width="800" height="500" fill="url(#g)"/><path d="M0 380 Q200 330 400 370 T800 350 V500 H0Z" fill="hsl(${h},30%,45%)" opacity=".55"/><g fill="none" stroke="hsl(${h},30%,25%)" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" opacity=".55" transform="translate(330 150) scale(6)"><path d="M6.5 20.5C4.6 18.6 3.5 15.6 3.5 12.5c0-5 3.8-9 8.5-9s8.5 4 8.5 9c0 3.1-1.1 6.1-3 8"/></g></svg>`;
}

function stripePage(id) {
  const s = checkouts.get(id);
  if (!s) return "<!doctype html><title>Not found</title><p>No such checkout.</p>";
  const done = s.success_url.replace("{CHECKOUT_SESSION_ID}", id);
  return `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Stripe test checkout</title>
<style>body{font-family:system-ui,sans-serif;background:#f6f9fc;display:grid;place-items:center;min-height:100vh;margin:0}main{background:#fff;border-radius:12px;box-shadow:0 2px 12px #0002;padding:32px;max-width:380px;width:90%}h1{font-size:20px}p{color:#425466}.amt{font-size:32px;font-weight:700;color:#0a2540}button,a.b{display:block;width:100%;padding:14px;border-radius:8px;border:0;background:#635bff;color:#fff;font-size:17px;font-weight:600;text-align:center;text-decoration:none;margin-top:16px}a.c{display:block;text-align:center;margin-top:14px;color:#635bff}.t{background:#fff4e5;color:#8a4b00;border-radius:6px;padding:6px 10px;font-size:13px;display:inline-block}</style></head>
<body><main><span class="t">TEST MODE</span><h1>${s.name}</h1><p class="amt">$${(s.amount_total / 100).toFixed(2)}</p><p>Card 4242 4242 4242 4242 (test)</p>
<form method="post" action="/v1/checkout/sessions/${id}/pay"><button type="submit">Pay $${(s.amount_total / 100).toFixed(2)}</button></form>
<a class="c" href="${s.cancel_url}">Cancel</a></main><script>window.__done=${JSON.stringify(done)}</script></body></html>`;
}

/** Handles a request if it belongs to the community stand-in. Returns true when it answered. */
export function communityRoute(req, res, url, body, raw, send) {
  const p = url.pathname;
  if (p === "/__community") {
    mode = url.searchParams.get("mode") ?? "normal";
    T = world(mode === "fail" || mode === "minor" ? "normal" : mode);
    return send(res, 200, { mode }), true;
  }
  // Stripe stand-in
  if (p === "/v1/checkout/sessions" && req.method === "POST") {
    const f = new URLSearchParams(raw);
    const id = `cs_test_${randomUUID().replace(/-/g, "").slice(0, 24)}`;
    const host = req.headers.host;
    const s = { id, url: `http://${host}/__stripe/${id}`, payment_status: "unpaid", amount_total: Number(f.get("line_items[0][price_data][unit_amount]")),
      name: f.get("line_items[0][price_data][product_data][name]"), success_url: f.get("success_url"), cancel_url: f.get("cancel_url"),
      metadata: { donation_id: f.get("metadata[donation_id]"), fundraiser_id: f.get("metadata[fundraiser_id]") } };
    checkouts.set(id, s);
    return send(res, 200, s), true;
  }
  let m = /^\/v1\/checkout\/sessions\/([A-Za-z0-9_]+)\/pay$/.exec(p);
  if (m && req.method === "POST") {
    const s = checkouts.get(m[1]);
    if (!s) return send(res, 404, {}), true;
    s.payment_status = "paid";
    res.writeHead(303, { Location: s.success_url.replace("{CHECKOUT_SESSION_ID}", s.id) });
    return res.end(), true;
  }
  m = /^\/v1\/checkout\/sessions\/([A-Za-z0-9_]+)$/.exec(p);
  if (m && req.method === "GET") {
    const s = checkouts.get(m[1]);
    return (s ? send(res, 200, s) : send(res, 404, { error: { message: "No such checkout.session" } })), true;
  }
  m = /^\/__stripe\/([A-Za-z0-9_]+)$/.exec(p);
  if (m) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(stripePage(m[1])), true;
  }
  // Photos: sign community photo paths and serve a placeholder picture for them.
  if (p.startsWith("/storage/v1/object/sign/photos") && (body.paths ?? []).some((x) => String(x).includes("/community/"))) {
    return send(res, 200, body.paths.map((x) => ({ path: x, signedURL: `/object/mock-photo/${x}`, error: null }))), true;
  }
  if (p.startsWith("/storage/v1/object/mock-photo/")) {
    res.writeHead(200, { "Content-Type": "image/svg+xml" });
    return res.end(svg(p)), true;
  }
  // Rows and functions
  if (p === "/rest/v1/profiles" && req.method === "GET" && String(url.searchParams.get("kind") ?? "").startsWith("in.")) {
    return send(res, 200, mode === "empty" ? [] : MY_PAGES.map((id) => ({ id, ...PROFILES[id] }))), true;
  }
  const table = p.slice("/rest/v1/".length);
  if (p.startsWith("/rest/v1/") && table in T && !["events", "classes", "entries", "results"].includes(table)) {
    if (mode === "fail") return send(res, 500, { code: "XX000", message: "sample failure" }), true;
    const [code, out] = rest(req, table, url, body);
    const single = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
    return send(res, code, single ? out[0] ?? null : out), true;
  }
  if (p.startsWith("/rest/v1/rpc/")) {
    const fn = p.slice("/rest/v1/rpc/".length);
    if (mode === "fail" && fn !== "is_minor_account") {
      const r = rpc(fn, body);
      if (r !== undefined) return send(res, 500, { code: "XX000", message: "sample failure" }), true;
    }
    const out = rpc(fn, body);
    if (out === undefined) return false;
    if (out && typeof out === "object" && "__error" in out) return send(res, 400, { code: "P0001", message: out.__error }), true;
    return send(res, 200, out), true;
  }
  return false;
}
