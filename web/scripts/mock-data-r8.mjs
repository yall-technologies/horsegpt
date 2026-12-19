// Dev-only sample data for the social screens (feed, posts, messages, notifications), used by mock-supabase.mjs.
// Made-up people ("... Sample") and sample farms only. No real members, emails or phone numbers.
//   GET /__r8?mode=normal|empty|missing|fail  switches every social function at once (for the state screenshots).
import { rows, setRows } from "./mock-real.mjs";
const ME = "00000000-0000-4000-8000-000000000001";
const ago = (h) => new Date(Date.now() - h * 3600_000).toISOString();
const id = (n) => `80000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const PEOPLE = {
  dana: { user_id: id(901), display_name: "Dana Sample", member_no: 2101, context: "Cedar Draw Performance Horses", follows_me: true, i_follow: true },
  casey: { user_id: id(902), display_name: "Casey Sample", member_no: 2102, context: "Barrel racer, Weatherford TX", follows_me: true, i_follow: true },
  jordan: { user_id: id(903), display_name: "Jordan Sample", member_no: 2103, context: "Trainer", follows_me: false, i_follow: true },
  vet: { user_id: id(904), display_name: "Sample Equine Vet Clinic", member_no: 2104, context: "Vet clinic, Stephenville TX", follows_me: true, i_follow: true },
  riley: { user_id: id(905), display_name: "Riley Sample", member_no: 2105, context: "Sample Winter Barrel Series", follows_me: false, i_follow: true },
  taylor: { user_id: id(906), display_name: "Taylor Sample", member_no: 2106, context: null, follows_me: false, i_follow: false },
  morgan: { user_id: id(907), display_name: "Morgan Sample", member_no: 2107, context: "Youth rider", follows_me: false, i_follow: false },
};
const FARM = "10000000-0000-4000-8000-000000000001";
const EVENT_ID = "44444444-4444-4444-8444-444444444444";

const post = (n, who, h, extra) => ({
  id: id(n), author_id: who.user_id, author_name: who.display_name, author_member_no: who.member_no, mine: false,
  body: "", media: [], audience: "members", created_at: ago(h),
  horse_id: null, horse_name: null, profile_id: null, profile_name: null, profile_slug: null, event_id: null, event_name: null,
  result: null, comment_count: 0, reactions: {}, my_reaction: null, reason: null, ...extra,
});
const ME_PERSON = { user_id: ME, display_name: "Sample Rider", member_no: 1024 };
const LONG = "Big thank you to everyone who helped this weekend. Rio hauled great, ate and drank the whole trip, and came home sound. " +
  "We changed two things this month: more long trotting on the hills, and a slower warm-up before the run. Her times dropped by almost half a second. " +
  "Next up is the spring futurity. If anyone is hauling that way and has an open spot, send me a message. " +
  "Also, if you have tips for keeping a mare relaxed in the alley, I would love to hear them in the comments.";

const FEED = [
  post(1, PEOPLE.dana, 2, {
    body: "New foal on the ground this morning. Filly out of Goldie, and she was up and nursing in twenty minutes. Mom and baby are doing great. Names welcome in the comments.",
    media: [{ path: `${PEOPLE.dana.user_id}/${id(1)}/0-foal.jpg`, kind: "photo", name: "foal.jpg" }, { path: `${PEOPLE.dana.user_id}/${id(1)}/1-mare.jpg`, kind: "photo", name: "mare.jpg" }],
    horse_id: "20000000-0000-4000-8000-000000000003", horse_name: "Sample horse three (Goldie)", profile_id: FARM, profile_name: "Cedar Draw Performance Horses", profile_slug: "cedar-draw-performance-horses",
    comment_count: 3, reactions: { like: 14, well_done: 5 }, reason: "You follow Cedar Draw Performance Horses",
  }),
  post(2, PEOPLE.casey, 5, {
    body: "Clean run tonight in the 1D. So proud of this horse. Thanks @cedar-draw for the tune-up last week.",
    event_id: EVENT_ID, event_name: "Sample: Winter Series barrel race", horse_id: "20000000-0000-4000-8000-000000000002", horse_name: "Sample horse two",
    result: { id: id(501), horse_name: "Sample horse two", event_name: "Sample: Winter Series barrel race", class_name: "Open 1D", place: 1, time_text: "15.832", event_date: "2026-12-12" },
    comment_count: 6, reactions: { like: 22, well_done: 17 }, my_reaction: "well_done", reason: "You follow Casey Sample",
  }),
  post(3, PEOPLE.jordan, 20, {
    body: "Slow work on the pattern today. Working on rating the first barrel without pulling.",
    media: [{ path: `${PEOPLE.jordan.user_id}/${id(3)}/0-pattern.mp4`, kind: "video", name: "pattern.mp4" }],
    audience: "followers", comment_count: 1, reactions: { like: 6, helpful: 3 }, my_reaction: "like", reason: "You follow Jordan Sample",
  }),
  post(4, PEOPLE.riley, 30, {
    body: "Entries for the Winter Series close Friday at 11 pm. The draw is posted Saturday morning. Stalls are limited, so book early.",
    event_id: EVENT_ID, event_name: "Sample: Winter Series barrel race", profile_id: "10000000-0000-4000-8000-000000000003", profile_name: "Sample Winter Barrel Series", profile_slug: "sample-winter-barrel-series",
    reactions: { helpful: 9 }, reason: "You follow the event Sample Winter Barrel Series",
  }),
  post(5, ME_PERSON, 50, {
    mine: true, body: LONG, audience: "followers", horse_id: "20000000-0000-4000-8000-000000000005", horse_name: "SAMPLE BRISK ARROW (Rio)",
    media: [{ path: `${ME}/${id(5)}/0-rio.jpg`, kind: "photo", name: "rio.jpg" }, { path: `${ME}/${id(5)}/1-trailer.jpg`, kind: "photo", name: "trailer.jpg" }, { path: `${ME}/${id(5)}/2-arena.jpg`, kind: "photo", name: "arena.jpg" }],
    comment_count: 0, reactions: { like: 3 },
  }),
];
const EVERYONE_ONLY = [
  post(6, PEOPLE.morgan, 1, { body: "First time running poles at a big show today. I knocked one but I'm still happy with how my pony handled the crowd.", reactions: { like: 31, well_done: 12 }, comment_count: 8 }),
];

const COMMENTS = {
  [id(1)]: [
    { id: id(601), author_id: PEOPLE.casey.user_id, author_name: "Casey Sample", author_member_no: 2102, body: "She's beautiful! How about Winter Rose since it's December?", created_at: ago(1.8), mine: false },
    { id: id(602), author_id: ME, author_name: "Sample Rider", author_member_no: 1024, body: "Congratulations! Goldie always throws such pretty babies.", created_at: ago(1.2), mine: true },
    { id: id(603), author_id: PEOPLE.jordan.user_id, author_name: "Jordan Sample", author_member_no: 2103, body: "Great job on the foaling. That's a lot of leg on her.", created_at: ago(0.5), mine: false },
  ],
};

const T = (n, who, extra) => ({
  thread_id: id(700 + n), other_id: who.user_id, other_name: who.display_name, other_member_no: who.member_no,
  last_body: "", last_at: ago(1), last_from_me: false, unread: 0, status: "open", blocked: false,
  i_follow: who.i_follow, follows_me: who.follows_me, ...extra,
});
const INBOX = [
  T(1, PEOPLE.dana, { last_body: "Can you bring her Thursday morning for the shoeing? The farrier comes at 8.", last_at: ago(0.3), unread: 2 }),
  T(2, PEOPLE.vet, { last_body: "Coggins results are in. All negative. The paper is in your files.", last_at: ago(6) }),
  T(3, PEOPLE.casey, { last_body: "Congrats on the run! That turn on the second barrel was perfect.", last_at: ago(26), last_from_me: true }),
  T(4, PEOPLE.jordan, { last_body: "Hi, is the bay gelding still for sale?", last_at: ago(48), last_from_me: true, status: "sent_request" }),
];
const REQUESTS = [
  T(5, PEOPLE.taylor, { last_body: "Hi! I saw your mare on the feed. Is she for sale? I can send a deposit today, just text me the code you get.", last_at: ago(3), unread: 1, status: "request" }),
  T(6, PEOPLE.morgan, { last_body: "Hello from the Abilene show. Loved watching your run!", last_at: ago(30), unread: 1, status: "request" }),
];
const msg = (n, mine, h, body, read = true) => ({ id: id(800 + n), from_me: mine, body, sent_at: ago(h), read_at: read ? ago(h - 0.05) : null });
const MESSAGES = {
  [id(701)]: [
    msg(1, false, 26, "Hey, the farrier moved his day. Are you still wanting front shoes reset on Rio?"),
    msg(2, true, 25.5, "Yes please. And can he look at her left hind? She was a little short on it after the trailer ride."),
    msg(3, false, 25, "Will do. I'll have him check it and send you a photo."),
    msg(4, true, 3, "Thank you! How did the foal do last night?"),
    msg(5, false, 0.5, "Up and nursing. I posted pictures on the feed."),
    msg(6, false, 0.3, "Can you bring her Thursday morning for the shoeing? The farrier comes at 8.", false),
  ],
  [id(705)]: [msg(9, false, 3, "Hi! I saw your mare on the feed. Is she for sale? I can send a deposit today, just text me the code you get.", false)],
  [id(704)]: [msg(10, true, 48, "Hi, is the bay gelding still for sale?", false)],
};

const NOTIFS = [
  { id: id(901), kind: "role_claim", actor_name: "Jordan Sample", actor_member_no: 2103, body: "Jordan Sample says they are the trainer of SAMPLE BRISK ARROW. Is that right?", link: "/horses/5447175?name=SAMPLE%20BRISK%20ARROW&tab=people", created_at: ago(0.7), read_at: null },
  { id: id(902), kind: "result_dispute", actor_name: "Casey Sample", actor_member_no: 2102, body: "Casey Sample says a result is wrong: Sample horse two placed 2nd at the Winter Series, not 3rd.", link: "/results", created_at: ago(4), read_at: null },
  { id: id(903), kind: "message_request", actor_name: "Taylor Sample", actor_member_no: 2106, body: "Taylor Sample wants to send you a message. You don't follow them.", link: "/messages?box=requests", created_at: ago(3), read_at: null },
  { id: id(904), kind: "comment", actor_name: "Jordan Sample", actor_member_no: 2103, body: "Jordan Sample commented on Cedar Draw's foal post: \"Great job on the foaling.\"", link: `/feed/${id(1)}#comments`, created_at: ago(0.5), read_at: null },
  { id: id(905), kind: "follow", actor_name: "Morgan Sample", actor_member_no: 2107, body: "Morgan Sample started following you.", link: "/members/2107", created_at: ago(8), read_at: null },
  { id: id(906), kind: "mention", actor_name: "Casey Sample", actor_member_no: 2102, body: "Casey Sample mentioned Cedar Draw Performance Horses in a post.", link: `/feed/${id(2)}`, created_at: ago(5), read_at: ago(4) },
  { id: id(907), kind: "reaction", actor_name: "Dana Sample", actor_member_no: 2101, body: "Dana Sample and 2 others liked your post about Rio.", link: `/feed/${id(5)}`, created_at: ago(30), read_at: ago(29) },
  { id: id(908), kind: "follow", actor_name: "Sample Equine Vet Clinic", actor_member_no: 2104, body: "Sample Equine Vet Clinic started following you.", link: "/members/2104", created_at: ago(72), read_at: ago(70) },
];

export const R8_MISSING = Symbol("r8-missing");
export const R8_FAIL = Symbol("r8-fail");

// The samples above as rows of the real tables (posts, post_tags, post_comments, post_reactions, notifications,
// follows) and the real functions' answers (my_feed, member_card, member_search, member_lookup, dm_threads,
// dm_messages, dm_open, dm_send, dm_mark_read, notifications_mark_read).

const ALL_PEOPLE = Object.values(PEOPLE);
const REACTION_OUT = { like: "like", well_done: "congrats", helpful: "love" };
const AUDIENCE_OUT = { members: "everyone", followers: "followers", team: "team" };
const byName = Object.fromEntries([...ALL_PEOPLE, ME_PERSON].map((p) => [p.display_name, p.user_id]));
export function seedR8() {
  const all = [...EVERYONE_ONLY, ...FEED];
  setRows("posts", all.map((p) => ({ id: p.id, author: p.author_id, body: p.body, media: (p.media ?? []).map((m) => m.path), audience: AUDIENCE_OUT[p.audience] ?? "everyone",
    team_profile_id: null, share_kind: p.result ? "result" : p.event_id ? "event" : null, share_ref: p.result?.id ?? p.event_id ?? null,
    share_snapshot: p.result ? { horse_name: p.result.horse_name, event_name: p.result.event_name, class_name: p.result.class_name, place: p.result.place, time_text: p.result.time_text, event_date: p.result.event_date } : null,
    created_at: p.created_at, hidden_at: null })));
  setRows("post_tags", all.flatMap((p) => [
    ...(p.horse_id ? [{ post_id: p.id, tag_kind: "animal", tag_id: p.horse_id }] : []),
    ...(p.profile_id ? [{ post_id: p.id, tag_kind: "profile", tag_id: p.profile_id }] : []),
  ]));
  setRows("post_comments", Object.entries(COMMENTS).flatMap(([post_id, list]) => list.map((c) => ({ id: c.id, post_id, author: c.author_id, body: c.body, created_at: c.created_at, hidden_at: null }))));
  // Reaction counts as rows from sample members (the counts above), and mine.
  let n = 0;
  setRows("post_reactions", all.flatMap((p) => Object.entries(p.reactions ?? {}).flatMap(([k, count]) =>
    Array.from({ length: count - (p.my_reaction === k ? 1 : 0) }, () => ({ post_id: p.id, user_id: id(10000 + n++), kind: REACTION_OUT[k], created_at: p.created_at })))
    .concat(p.my_reaction ? [{ post_id: p.id, user_id: ME, kind: REACTION_OUT[p.my_reaction], created_at: p.created_at }] : [])));
  setRows("notifications", NOTIFS.map((x) => ({ id: x.id, user_id: ME, category: "social", kind: x.kind, title: null, body: x.body, link: x.link,
    actor: byName[x.actor_name] ?? null, ref_kind: null, ref_id: null, created_at: x.created_at, read_at: x.read_at })));
  setRows("follows", ALL_PEOPLE.flatMap((p) => [
    ...(p.i_follow ? [{ id: randomId(), follower: ME, target_kind: "member", target_id: p.user_id, created_at: ago(100) }] : []),
    ...(p.follows_me ? [{ id: randomId(), follower: p.user_id, target_kind: "member", target_id: ME, created_at: ago(100) }] : []),
  ]).concat([{ id: randomId(), follower: ME, target_kind: "profile", target_id: FARM, created_at: ago(100) }]));
}
const randomId = () => crypto.randomUUID();
const THREADS = [...INBOX];
const card = (p) => ({ user_id: p.user_id, member_no: p.member_no, display_name: p.display_name, roles: ["rider"], city: "Sample town", residence_state: "TX", photo_path: null });

const SOCIAL_FUNCTIONS = new Set(["my_feed", "dm_threads", "dm_messages", "dm_open", "dm_send", "dm_mark_read", "notifications_mark_read"]);
const SOCIAL_TABLES = new Set(["posts", "post_tags", "post_comments", "post_reactions", "notifications"]);
let mode = "normal";
export const r8Mode = () => mode;
export const isSocialTable = (t) => SOCIAL_TABLES.has(t);

// Answers the social functions (undefined for any other name).
export function rpcR8(name, body) {
  if (name === "member_lookup") { const p = ALL_PEOPLE.find((x) => x.member_no === Number(body.p_member_no)); return p ? p.user_id : undefined; }
  if (name === "member_card") { const p = [...ALL_PEOPLE, ME_PERSON].find((x) => x.user_id === body.p_user); return p ? [card(p)] : undefined; }
  if (name === "member_search") {
    const q = String(body.p_q ?? "").toLowerCase();
    return ALL_PEOPLE.filter((p) => p.display_name.toLowerCase().includes(q) || String(p.member_no) === q || (p.context ?? "").toLowerCase().includes(q)).map(card);
  }
  if (!SOCIAL_FUNCTIONS.has(name)) return undefined;
  if (mode === "missing") return R8_MISSING;
  if (mode === "fail" && name !== "dm_mark_read") return R8_FAIL;
  const empty = mode === "empty";
  switch (name) {
    case "my_feed": {
      if (empty || body.p_before) return [];
      const following = new Set(rows("follows").filter((f) => f.follower === ME).map((f) => f.target_id));
      return rows("posts").filter((p) => p.author === ME || following.has(p.author) || rows("post_tags").some((t) => t.post_id === p.id && following.has(t.tag_id)))
        .sort((a, b) => b.created_at.localeCompare(a.created_at)).map((p) => ({ ...p, author_name: [...ALL_PEOPLE, ME_PERSON].find((x) => x.user_id === p.author)?.display_name ?? "Member",
          comments: rows("post_comments").filter((c) => c.post_id === p.id).length, reactions: rows("post_reactions").filter((r) => r.post_id === p.id).length,
          my_reaction: rows("post_reactions").find((r) => r.post_id === p.id && r.user_id === ME)?.kind ?? null, hidden: false }));
    }
    case "dm_threads": return empty ? [] : THREADS.map((t) => ({ thread_id: t.thread_id, other_user: t.other_id, other_name: t.other_name, last_message_at: t.last_at, preview: t.last_body, unread: t.unread }));
    case "dm_messages": return body.p_before ? [] : [...(MESSAGES[body.p_thread] ?? [])].reverse().map((m) => ({ id: m.id, mine: m.from_me, body: m.body, attachments: [], card: null, created_at: m.sent_at, hidden: false }));
    case "dm_send": { (MESSAGES[body.p_thread] ??= []).push({ id: crypto.randomUUID(), from_me: true, body: body.p_body, sent_at: new Date().toISOString(), read_at: null }); return crypto.randomUUID(); }
    case "dm_open": { const t = THREADS.find((x) => x.other_id === body.p_user); return t ? t.thread_id : id(701); }
    case "dm_mark_read": { const t = THREADS.find((x) => x.thread_id === body.p_thread); if (t) t.unread = 0; return null; }
    case "notifications_mark_read": { let k = 0; for (const x of rows("notifications")) if (!x.read_at) { x.read_at = new Date().toISOString(); k++; } return k; }
    default: return undefined;
  }
}

// Flat sample "photos" (one color and a label), so the feed screenshots have pictures without real photos.
const COLORS = ["#C9B79C", "#9FB3A6", "#D8C7A8", "#B7A58C", "#A9BFC4", "#CDBFA4"];
function sampleSvg(name) {
  const n = [...name].reduce((a, c) => a + c.charCodeAt(0), 0);
  const c = COLORS[n % COLORS.length];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"><rect width="800" height="600" fill="${c}"/>` +
    `<path d="M0 430 L800 400 L800 600 L0 600 Z" fill="#8C7A5E" opacity=".35"/>` +
    `<text x="400" y="310" font-family="Inter, Arial, sans-serif" font-size="34" font-weight="600" fill="#14201F" text-anchor="middle">Sample photo: ${name.replace(/[^\w. -]/g, "")}</text></svg>`;
}

// Handles /__r8, social storage links and the social functions. Returns true when it answered.
export function r8Route(req, res, url, body, send) {
  if (url.pathname === "/__r8") { mode = url.searchParams.get("mode") ?? "normal"; send(res, 200, { mode }); return true; }
  if (url.pathname === "/storage/v1/object/sign/post-media") {
    send(res, 200, (body.paths ?? []).map((p) => ({ path: p, signedURL: `/r8-sample/${encodeURIComponent(p.split("/").pop())}`, error: null })));
    return true;
  }
  if (url.pathname.startsWith("/storage/v1/r8-sample/")) {
    res.writeHead(200, { "Content-Type": "image/svg+xml", "Access-Control-Allow-Origin": "*" });
    res.end(sampleSvg(decodeURIComponent(url.pathname.split("/").pop())));
    return true;
  }
  // The social tables follow the same switch (missing / fail / empty).
  const table = url.pathname.slice("/rest/v1/".length);
  if (url.pathname.startsWith("/rest/v1/") && isSocialTable(table) && mode !== "normal") {
    if (mode === "missing") send(res, 404, { code: "PGRST205", message: `Could not find the table 'horsegpt.${table}' (sample: not built yet)` });
    else if (mode === "fail") send(res, 500, { code: "XX000", message: "sample failure" });
    else if (req.method === "GET") send(res, 200, String(req.headers.accept ?? "").includes("vnd.pgrst.object") ? null : []);
    else return false;
    return true;
  }
  if (url.pathname.startsWith("/rest/v1/rpc/")) {
    const out = rpcR8(url.pathname.slice("/rest/v1/rpc/".length), body);
    if (out === undefined) return false;
    if (out === R8_MISSING) send(res, 404, { code: "PGRST202", message: "Could not find the function (sample: not built yet)" });
    else if (out === R8_FAIL) send(res, 500, { code: "XX000", message: "sample failure" });
    else send(res, 200, out);
    return true;
  }
  return false;
}
