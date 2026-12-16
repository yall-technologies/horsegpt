// Dev-only sample data for Wave 5 (groups, barn announcements, Meet, fan games), used by scripts/mock-supabase.mjs
// through mock-w5/index.mjs. Return true when this handler answered the request. Made-up people and places only.
//   GET /__w5groups?mode=normal|empty|missing|fail&meet=on|off|minor   switches every function here at once.
const ME = "00000000-0000-4000-8000-000000000001";
const ago = (h) => new Date(Date.now() - h * 3600_000).toISOString();
const day = (d) => new Date(Date.now() + d * 86400_000).toISOString().slice(0, 10);
const id = (n) => `85000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

let mode = "normal";
let meet = "on";

const P = {
  dana: { user_id: id(901), name: "Dana Sample", no: 2101 },
  casey: { user_id: id(902), name: "Casey Sample", no: 2102 },
  jordan: { user_id: id(903), name: "Jordan Sample", no: 2103 },
  riley: { user_id: id(905), name: "Riley Sample", no: 2105 },
  young: { user_id: id(907), name: "Young rider M. S.", no: null, young: true },
};

const GROUPS = {
  "sample-valley-barrel-club": {
    id: id(1), slug: "sample-valley-barrel-club", name: "Sample Valley Barrel Club", kind: "club",
    about: "Barrel racers around Sample Valley. Practice nights are Tuesdays at the county arena. Everyone is welcome, from first-timers to 1D riders.",
    city: "Ogden", state: "UT", join_rule: "ask", visibility: "members", donate_url: null, animal_id: null, animal_name: null,
    owner_id: ME, member_count: 24, my_role: "owner", my_status: "active", pending_requests: 2, created_at: ago(900), hidden: false,
  },
  "sample-trail-riders": {
    id: id(2), slug: "sample-trail-riders", name: "Sample Trail Riders", kind: "riding_group",
    about: "Weekend trail rides in the foothills. We post the trail and the meeting spot on Thursdays.",
    city: "Logan", state: "UT", join_rule: "open", visibility: "members", donate_url: null, animal_id: null, animal_name: null,
    owner_id: P.dana.user_id, member_count: 57, my_role: null, my_status: null, pending_requests: 0, created_at: ago(2000), hidden: false,
  },
  "sample-hope-horse-rescue": {
    id: id(3), slug: "sample-hope-horse-rescue", name: "Sample Hope Horse Rescue", kind: "rescue",
    about: "We take in horses from feedlots and auctions, get them sound and find them homes. Volunteers welcome on Saturdays.",
    city: "Provo", state: "UT", join_rule: "open", visibility: "members", donate_url: "https://example.org/sample-hope-donate",
    animal_id: null, animal_name: null, owner_id: P.casey.user_id, member_count: 112, my_role: "member", my_status: "active",
    pending_requests: 0, created_at: ago(4000), hidden: false,
  },
  "owners-of-sample-fast-filly": {
    id: id(4), slug: "owners-of-sample-fast-filly", name: "Owners of Sample Fast Filly", kind: "ownership",
    about: "Updates for the partners in Sample Fast Filly: works, vet notes and race entries.", city: null, state: null,
    join_rule: "invite", visibility: "hidden", donate_url: null, animal_id: id(70), animal_name: "Sample Fast Filly",
    owner_id: ME, member_count: 4, my_role: "owner", my_status: "active", pending_requests: 0, created_at: ago(300), hidden: false,
  },
};
const LONG_NAME = "Sample Northern Utah Youth and Open Barrel Racing Association Weekend Practice Group";

const MY_GROUPS = [
  { ...pick(GROUPS["sample-valley-barrel-club"]), last_activity: ago(1), unread: 3 },
  { ...pick(GROUPS["owners-of-sample-fast-filly"]), last_activity: ago(5), unread: 0 },
  { ...pick(GROUPS["sample-hope-horse-rescue"]), last_activity: ago(30), unread: 0 },
  { id: id(5), slug: "sample-4h-horse-club", name: "Sample County 4-H Horse Club", kind: "club", member_count: 38, my_role: "member", my_status: "invited", last_activity: ago(2), unread: 0 },
  { id: id(6), slug: "sample-long-name", name: LONG_NAME, kind: "team", member_count: 9, my_role: "member", my_status: "requested", last_activity: ago(80), unread: 0 },
];
function pick(g) { return { id: g.id, slug: g.slug, name: g.name, kind: g.kind, member_count: g.member_count, my_role: g.my_role, my_status: g.my_status }; }

const FOUND = Object.values(GROUPS).filter((g) => g.visibility === "members").map((g) => ({
  id: g.id, slug: g.slug, name: g.name, kind: g.kind, about: g.about, city: g.city, state: g.state, join_rule: g.join_rule,
  member_count: g.member_count, my_status: g.my_status,
}));

const MEMBERS = [
  { user_id: ME, display_name: "Sample Rider", member_no: 1024, role: "owner", status: "active", request_note: null, joined_at: ago(900), is_me: true, can_message: false, is_young: false },
  { user_id: P.jordan.user_id, display_name: P.jordan.name, member_no: P.jordan.no, role: "admin", status: "active", request_note: null, joined_at: ago(800), is_me: false, can_message: true, is_young: false },
  { user_id: P.casey.user_id, display_name: P.casey.name, member_no: P.casey.no, role: "member", status: "active", request_note: null, joined_at: ago(600), is_me: false, can_message: true, is_young: false },
  { user_id: P.young.user_id, display_name: P.young.name, member_no: null, role: "member", status: "active", request_note: null, joined_at: ago(400), is_me: false, can_message: false, is_young: true },
  { user_id: P.riley.user_id, display_name: P.riley.name, member_no: P.riley.no, role: "member", status: "requested", request_note: "I ride with Casey on Tuesdays.", joined_at: null, is_me: false, can_message: true, is_young: false },
  { user_id: P.dana.user_id, display_name: P.dana.name, member_no: P.dana.no, role: "member", status: "requested", request_note: null, joined_at: null, is_me: false, can_message: true, is_young: false },
];

const POSTS = [
  { id: id(101), author: P.jordan.user_id, author_name: P.jordan.name, body: "Practice is on for Tuesday. The arena was worked this morning and the ground is good. Bring a halter for the tie rail.", share_kind: null, share_snapshot: null, created_at: ago(1), mine: false, can_delete: true },
  { id: id(102), author: P.casey.user_id, author_name: P.casey.name, body: "Long trot sets today before the snow.", share_kind: "ride",
    share_snapshot: { kind: "ride", on_date: day(-1), ride_kind: "ride", minutes: 45, distance_m: 8046.72, what: "Long trot sets", horse_name: "Sample Bay Mare" }, created_at: ago(20), mine: false, can_delete: true },
  { id: id(103), author: ME, author_name: "Sample Rider", body: null, share_kind: "ride_stats",
    share_snapshot: { kind: "ride_stats", month: day(0).slice(0, 8) + "01", rides: 14, minutes: 690, distance_m: 61000, horses: 2 }, created_at: ago(40), mine: true, can_delete: true },
  { id: id(104), author: P.young.user_id, author_name: P.young.name, body: "Thank you for the lesson tips! My first clean run this weekend. " + "We worked on keeping my eyes up through the turn and it really helped. ".repeat(3), share_kind: null, share_snapshot: null, created_at: ago(70), mine: false, can_delete: true },
];

const CHAT = [
  { id: id(201), sender: P.jordan.user_id, sender_name: P.jordan.name, mine: false, body: "Who's hauling to the Saturday jackpot?", created_at: ago(5) },
  { id: id(202), sender: ME, sender_name: "Sample Rider", mine: true, body: "We are. I have one open spot in the trailer.", created_at: ago(4.8) },
  { id: id(203), sender: P.casey.user_id, sender_name: P.casey.name, mine: false, body: "I'd love the spot if it's still open. I can be at your barn by 6.", created_at: ago(4.5) },
  { id: id(204), sender: P.young.user_id, sender_name: P.young.name, mine: false, body: "Is the practice still on if it rains?", created_at: ago(1) },
];

const RIDES = [
  { id: id(301), on_date: day(-1), kind: "ride", minutes: 45, distance_m: 8046.72, what: "Long trot sets", horse_name: "Sample Bay Mare" },
  { id: id(302), on_date: day(-3), kind: "trail", minutes: 90, distance_m: 12000, what: null, horse_name: "Sample Gray Gelding" },
];
const STATS = { month: day(0).slice(0, 8) + "01", rides: 14, minutes: 690, distance_m: 61000, horses: 2 };

const BARNS = [{ barn_id: id(401), name: "Sample Creek Barn", slug: "sample-creek-barn", clients: 18, staff: 4 }];
const ANNOUNCEMENTS = [
  { id: id(411), barn_id: id(401), barn_name: "Sample Creek Barn", audience: "clients", title: "Farrier on Tuesday", body: "The farrier is here Tuesday from 8. Please have your horse in its stall by 7:30, or tell us by Monday if you need to move your day.", sender_id: ME, sender_name: "Sample Rider", sent_count: 18, created_at: ago(3), mine: true },
  { id: id(412), barn_id: id(401), barn_name: "Sample Creek Barn", audience: "everyone", title: "Arena closed Saturday morning", body: "We're dragging and watering the arena Saturday from 7 to 10. The round pen stays open.", sender_id: P.jordan.user_id, sender_name: P.jordan.name, sent_count: 22, created_at: ago(28), mine: false },
  { id: id(413), barn_id: id(402), barn_name: "Sample Ridge Stables", audience: "staff", title: "Holiday feeding schedule", body: "Morning feed moves to 7 on the 25th. Evening stays the same.", sender_id: P.dana.user_id, sender_name: P.dana.name, sent_count: null, created_at: ago(60), mine: false },
];

const MEET_ME = { status: "on", about: "Barrel racer, two horses, looking for people to haul and trail ride with.", looking_for: ["riding_buddy", "friends"], disciplines: "Barrels, trail", state: "UT" };
const CARDS = [
  { user_id: id(501), display_name: "Avery S.", about: "Ranch horse and cow work. Love long trail days and a good campfire after.", looking_for: ["riding_buddy", "dating"], disciplines: "Ranch riding, trail", state: "UT" },
  { user_id: id(502), display_name: "Quinn S.", about: "New to the area with an OTTB. Looking for people to ride with on weekends.", looking_for: ["friends", "riding_buddy"], disciplines: "Eventing", state: "UT" },
];
const MATCHES = [{ user_id: id(503), display_name: "Rowan S.", about: "Team roper, heeler. Always up for a practice pen.", looking_for: ["riding_buddy"], state: "ID", matched_at: ago(10) }];

const EVENTS = [
  { id: id(601), name: "Sample Fall Reining Classic", slug: "sample-fall-reining-classic", starts_on: day(5), ends_on: day(7), city: "Ogden", state: "UT", status: "published", picks_open: true, my_picks: 3, results_in: 0 },
  { id: id(602), name: "Sample Winter Barrel Series", slug: "sample-winter-barrel-series", starts_on: day(-2), ends_on: day(-1), city: "Logan", state: "UT", status: "final", picks_open: false, my_picks: 5, results_in: 42 },
];
const FIELD = [
  ["Sample Spin Doctor", "Sample Rider A", "Open Reining", true], ["Sample Slide Away", "Sample Rider B", "Open Reining", true],
  ["Sample Gold Chip", "Sample Rider C", "Non Pro", true], ["Sample Whiz Kid", "Sample Rider D", "Open Reining", false],
  ["Sample Smart Lil Gun", "Sample Rider E", "Rookie", false], ["Sample Shining Spark", "Sample Rider F", "Non Pro, Open Reining", false],
].map(([h, r, c, p]) => ({ horse_name: h, rider_name: r, pick_key: `${h}|${r}`.toLowerCase(), classes: c, picked: p }));
const PICKS = [
  { horse_name: "Sample Spin Doctor", rider_name: "Sample Rider A", pick_key: "a", points: 10, runs: 1 },
  { horse_name: "Sample Slide Away", rider_name: "Sample Rider B", pick_key: "b", points: 8, runs: 1 },
  { horse_name: "Sample Gold Chip", rider_name: "Sample Rider C", pick_key: "c", points: 0, runs: 1 },
];
const BOARD = [
  { place: 1, display_name: "Casey Sample", points: 31, picks: 5, is_me: false },
  { place: 2, display_name: "Sample Rider", points: 18, picks: 3, is_me: true },
  { place: 3, display_name: "Young rider M. S.", points: 18, picks: 5, is_me: false },
  { place: 4, display_name: "Dana Sample", points: 9, picks: 2, is_me: false },
];
const CLASSES = [
  { class_id: id(701), name: "Open Reining", discipline: "reining", runs: 3, scored_by_me: 2, official_posted: 2 },
  { class_id: id(702), name: "Non Pro Reining", discipline: "reining", runs: 0, scored_by_me: 0, official_posted: 0 },
];
const RUNS = [
  { result_id: id(801), run_order: 1, horse_name: "Sample Spin Doctor", rider_name: "Sample Rider A", my_score: 73, official_score: 74.5, official: true, fan_avg: 73.17, fans: 6, place: 1 },
  { result_id: id(802), run_order: 2, horse_name: "Sample Slide Away", rider_name: "Sample Rider B", my_score: 72, official_score: 72, official: true, fan_avg: 71.5, fans: 5, place: 3 },
  { result_id: id(803), run_order: 3, horse_name: "Sample Gold Chip", rider_name: "Sample Rider C", my_score: null, official_score: null, official: false, fan_avg: null, fans: 2, place: null },
];

function read(name, body) {
  switch (name) {
    case "group_page": return GROUPS[body.p_slug] ?? [];
    case "my_groups": return MY_GROUPS;
    case "group_search": return FOUND.filter((g) => !body.p_q || g.name.toLowerCase().includes(String(body.p_q).toLowerCase()));
    case "group_member_list": return MEMBERS;
    case "group_post_list": return POSTS;
    case "group_chat_messages": return [...CHAT].reverse();
    case "ride_stats": return mode === "empty" ? [{ ...STATS, rides: 0, minutes: 0, distance_m: 0, horses: 0 }] : [STATS];
    case "my_recent_rides": return RIDES;
    case "my_announce_barns": return BARNS;
    case "barn_announcements_list": return ANNOUNCEMENTS.filter((a) => !body.p_barn || a.barn_id === body.p_barn);
    case "meet_status": return meet === "minor" ? [{ status: "not_allowed", about: null, looking_for: null, disciplines: null, state: null }]
      : meet === "off" ? [{ status: "off", about: null, looking_for: null, disciplines: null, state: null }] : [MEET_ME];
    case "meet_cards": return CARDS;
    case "meet_matches": return MATCHES;
    case "fan_events": return EVENTS;
    case "fantasy_field": return FIELD;
    case "fantasy_my_picks": return PICKS;
    case "fantasy_leaderboard": return BOARD;
    case "fan_classes": return CLASSES;
    case "fan_class_board": return body.p_class === id(701) ? RUNS : [];
    default: return undefined;
  }
}
// "Empty" keeps the screen's own frame (the group page, my status) and empties the lists.
const KEEP_IN_EMPTY = new Set(["group_page", "meet_status", "fan_events", "ride_stats", "my_announce_barns"]);
const WRITES = new Set(["group_create", "group_update", "group_join", "group_answer_request", "group_invite", "group_invite_owners",
  "group_leave", "group_set_member", "group_post_add", "group_post_delete", "group_chat_send", "group_chat_mark_read", "group_chat_delete",
  "ride_share", "ride_stats_share", "barn_announce", "meet_set", "meet_choose", "meet_message", "fantasy_pick", "fan_score_set"]);

export function route(req, res, url, body, send) {
  if (url.pathname === "/__w5groups") {
    mode = url.searchParams.get("mode") ?? "normal";
    meet = url.searchParams.get("meet") ?? "on";
    return send(res, 200, { mode, meet }), true;
  }
  if (!url.pathname.startsWith("/rest/v1/rpc/")) return false;
  const name = url.pathname.slice("/rest/v1/rpc/".length);
  if (WRITES.has(name)) {
    if (name === "group_create") return send(res, 200, [{ id: id(1), slug: "sample-valley-barrel-club" }]), true;
    if (name === "meet_choose") return send(res, 200, "saved"), true;
    if (name === "group_invite_owners") return send(res, 200, 2), true;
    return send(res, 200, null), true;
  }
  const rows = read(name, body);
  if (rows === undefined) return false;
  if (mode === "missing") return send(res, 404, { code: "PGRST202", message: `Could not find the function horsegpt.${name}` }), true;
  if (mode === "fail") return send(res, 500, { code: "XX000", message: "sample failure" }), true;
  if (mode === "empty" && !KEEP_IN_EMPTY.has(name)) return send(res, 200, []), true;
  return send(res, 200, rows), true;
}
