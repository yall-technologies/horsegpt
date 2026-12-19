// Sample world for the community stand-in (scripts/mock-b.mjs): fixed ids, people, pages and the seeded rows.
import { randomUUID } from "node:crypto";

export const ME = "00000000-0000-4000-8000-000000000001";
export const U = (n) => `00000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`;
export const P_FARM = "22222222-0000-4000-8000-000000000001";
export const P_RESCUE = "22222222-0000-4000-8000-000000000002";
export const P_CLUB = "22222222-0000-4000-8000-000000000003";
export const P_OTHER_RESCUE = "22222222-0000-4000-8000-000000000004";
export const EV_SOON = "33333333-0000-4000-8000-000000000001";
export const EV_NOW = "33333333-0000-4000-8000-000000000002";
export const CLS_NOW = "44444444-0000-4000-8000-000000000003";
export const ago = (h) => new Date(Date.now() - h * 3600_000).toISOString();
export const day = (d) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
export const PEOPLE = {
  [ME]: "Sample Rider",
  [U(1)]: "Sample Trainer A.", [U(2)]: "Sample Groom B.", [U(3)]: "Sample Roper C.", [U(4)]: "Sample Eventer D.",
  [U(5)]: "Sample Breeder E.", [U(6)]: "Sample Reiner F.", [U(7)]: "S. G.", [U(8)]: "Sample Trail Rider H.", [U(9)]: "Sample Barrel Racer J.",
};
export const PROFILES = {
  [P_FARM]: { name: "Cedar Draw", slug: "cedar-draw-sample", kind: "farm" },
  [P_RESCUE]: { name: "Sample Horse Rescue", slug: "sample-horse-rescue", kind: "organization" },
  [P_CLUB]: { name: "Sample Riding Club", slug: "sample-riding-club", kind: "organization" },
  [P_OTHER_RESCUE]: { name: "Second Chance Sample Rescue", slug: "second-chance-sample", kind: "organization" },
};
export const MY_PAGES = [P_FARM, P_RESCUE];
export function world(mode) {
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
