// Dev-only sample data for the social screens (feed, posts, messages, notifications), used by mock-supabase.mjs.
// Made-up people ("... Sample") and sample farms only. No real members, emails or phone numbers.
//   GET /__r8?mode=normal|empty|missing|fail  switches every social function at once (for the state screenshots).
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
    mine: true, body: LONG, audience: "followers", horse_id: "20000000-0000-4000-8000-000000000005", horse_name: "ACRES OF DOCSANNA (Rio)",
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
  { id: id(901), kind: "role_claim", actor_name: "Jordan Sample", actor_member_no: 2103, body: "Jordan Sample says they are the trainer of ACRES OF DOCSANNA. Is that right?", link: "/horses/5447175?name=ACRES%20OF%20DOCSANNA&tab=people", created_at: ago(0.7), read_at: null },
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
let mode = "normal";

const NAMES = new Set(["feed_list", "post_get", "post_comments", "post_create", "post_delete", "comment_add", "comment_delete", "post_react",
  "notifications_list", "notifications_read_all", "result_share_card", "dm_inbox", "dm_thread_info", "dm_messages", "dm_mark_read", "dm_send",
  "dm_start", "dm_answer_request", "member_search", "dm_relation"]);
const ALL_PEOPLE = Object.values(PEOPLE);

// Returns undefined for functions that aren't the social ones (mock-supabase answers those as before).
export function rpcR8(name, body) {
  if (name === "member_lookup") { const p = ALL_PEOPLE.find((x) => x.member_no === Number(body.p_member_no)); return p ? p.user_id : undefined; }
  if (name === "member_card") {
    const p = ALL_PEOPLE.find((x) => x.user_id === body.p_user);
    return p ? [{ user_id: p.user_id, member_no: p.member_no, display_name: p.display_name, roles: ["rider"], city: "Sample town", residence_state: "TX", photo_path: null }] : undefined;
  }
  if (!NAMES.has(name)) return undefined;
  if (mode === "missing") return R8_MISSING;
  if (mode === "fail" && !["dm_mark_read"].includes(name)) return R8_FAIL;
  const empty = mode === "empty";
  const all = [...EVERYONE_ONLY, ...FEED];
  switch (name) {
    case "feed_list": return empty || body.p_before ? [] : body.p_scope === "everyone" ? all.filter((p) => p.audience === "members").sort((a, b) => b.created_at.localeCompare(a.created_at)) : FEED;
    case "post_get": return all.filter((p) => p.id === body.p_post);
    case "post_comments": return COMMENTS[body.p_post] ?? [];
    case "post_create": {
      const p = post(Date.now() % 100000, ME_PERSON, 0, { id: body.p_id, mine: true, body: body.p_body, media: body.p_media ?? [], audience: body.p_audience });
      FEED.unshift(p);
      return p.id;
    }
    case "comment_add": { (COMMENTS[body.p_post] ??= []).push({ id: crypto.randomUUID(), author_id: ME, author_name: "Sample Rider", author_member_no: 1024, body: body.p_body, created_at: new Date().toISOString(), mine: true }); return crypto.randomUUID(); }
    case "post_react": {
      const p = all.find((x) => x.id === body.p_post);
      if (p) {
        if (p.my_reaction) p.reactions[p.my_reaction] = Math.max(0, (p.reactions[p.my_reaction] ?? 1) - 1);
        p.my_reaction = body.p_reaction ?? null;
        if (p.my_reaction) p.reactions[p.my_reaction] = (p.reactions[p.my_reaction] ?? 0) + 1;
      }
      return null;
    }
    case "post_delete": case "comment_delete": case "notifications_read_all": case "dm_mark_read": case "dm_answer_request": return null;
    case "notifications_list": return empty ? [] : NOTIFS;
    case "result_share_card": return FEED[1].result && body.p_result === FEED[1].result.id ? [FEED[1].result] : [];
    case "dm_inbox": return empty ? [] : body.p_box === "requests" ? REQUESTS : INBOX;
    case "dm_thread_info": return [...INBOX, ...REQUESTS].filter((t) => t.thread_id === body.p_thread);
    case "dm_messages": return body.p_before ? [] : [...(MESSAGES[body.p_thread] ?? [])].reverse();
    case "dm_send": { (MESSAGES[body.p_thread] ??= []).push({ id: crypto.randomUUID(), from_me: true, body: body.p_body, sent_at: new Date().toISOString(), read_at: null }); return crypto.randomUUID(); }
    case "dm_start": { const t = [...INBOX, ...REQUESTS].find((x) => x.other_id === body.p_to); return t ? t.thread_id : id(701); }
    case "member_search": {
      const q = String(body.p_q ?? "").toLowerCase();
      return ALL_PEOPLE.filter((p) => p.display_name.toLowerCase().includes(q) || String(p.member_no) === q || (p.context ?? "").toLowerCase().includes(q));
    }
    case "dm_relation": { const p = ALL_PEOPLE.find((x) => x.user_id === body.p_user); return p ? [{ follows_me: p.follows_me, i_follow: p.i_follow }] : [{ follows_me: false, i_follow: false }]; }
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
  if (url.pathname === "/storage/v1/object/sign/social") {
    send(res, 200, (body.paths ?? []).map((p) => ({ path: p, signedURL: `/r8-sample/${encodeURIComponent(p.split("/").pop())}`, error: null })));
    return true;
  }
  if (url.pathname.startsWith("/storage/v1/r8-sample/")) {
    res.writeHead(200, { "Content-Type": "image/svg+xml", "Access-Control-Allow-Origin": "*" });
    res.end(sampleSvg(decodeURIComponent(url.pathname.split("/").pop())));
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
