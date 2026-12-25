// Dev-only sample data for Wave 5 (social screens on the live backend names), used by scripts/mock-supabase.mjs
// through mock-w5/index.mjs. Return true when this handler answered the request.
// Made-up people ("... Sample") and sample farms only. No real members, emails or phone numbers.
//   GET /__w5social?mode=normal|empty|missing|fail  switches every social function at once (for the state screenshots).
const ME = "00000000-0000-4000-8000-000000000001";
const ago = (h) => new Date(Date.now() - h * 3600_000).toISOString();
const id = (n) => `80000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const P = {
  dana: { user_id: id(901), name: "Dana Sample", no: 2101, i_follow: true, follows_me: true },
  casey: { user_id: id(902), name: "Casey Sample", no: 2102, i_follow: true, follows_me: true },
  jordan: { user_id: id(903), name: "Jordan Sample", no: 2103, i_follow: true, follows_me: false },
  vet: { user_id: id(904), name: "Sample Equine Vet Clinic", no: 2104, i_follow: true, follows_me: true },
  riley: { user_id: id(905), name: "Riley Sample", no: 2105, i_follow: false, follows_me: false },
  taylor: { user_id: id(906), name: "Taylor Sample", no: 2106, i_follow: false, follows_me: false },
  morgan: { user_id: id(907), name: "Morgan S.", no: 2107, i_follow: false, follows_me: false, minor: true },
};
const PEOPLE = Object.values(P);
const ME_P = { user_id: ME, name: "Sample Rider", no: 1024 };
const FARM = { kind: "profile", id: "10000000-0000-4000-8000-000000000001", name: "Cedar Draw Performance Horses", slug: "cedar-draw-performance-horses" };
const SERIES = { kind: "profile", id: "10000000-0000-4000-8000-000000000003", name: "Sample Winter Barrel Series", slug: "sample-winter-barrel-series" };
const horse = (n, name) => ({ kind: "animal", id: `20000000-0000-4000-8000-00000000000${n}`, name });

const LONG = "Big thank you to everyone who helped this weekend. Rio hauled great, ate and drank the whole trip, and came home sound. " +
  "We changed two things this month: more long trotting on the hills, and a slower warm-up before the run. Her times dropped by almost half a second. " +
  "Next up is the spring futurity. If anyone is hauling that way and has an open spot, send me a message. " +
  "Also, if you have tips for keeping a mare relaxed in the alley, I would love to hear them in the comments.";

const post = (n, who, h, extra) => ({
  id: id(n), author: who.user_id, author_name: who.name, author_member_no: who.no, mine: who.user_id === ME,
  body: "", media: [], audience: "everyone", team_profile_id: null, team_name: null, share_kind: null, share_ref: null, share_snapshot: null,
  created_at: ago(h), comments: 0, reactions: {}, my_reaction: null, tags: [], reason: null, hidden: false, hidden_reason: null, ...extra,
});
const FEED = [
  post(1, P.dana, 2, {
    body: "New foal on the ground this morning. Filly out of Goldie, and she was up and nursing in twenty minutes. Mom and baby are doing great. Names welcome in the comments.",
    media: [`${P.dana.user_id}/${id(1)}/0-foal.jpg`, `${P.dana.user_id}/${id(1)}/1-mare.jpg`],
    tags: [horse(3, "Sample horse three (Goldie)"), FARM], comments: 3, reactions: { like: 14, love: 5 }, reason: "You follow Cedar Draw Performance Horses",
  }),
  post(2, P.casey, 5, {
    body: "Clean run tonight in the 1D. So proud of this horse. Thanks @cedar-draw for the tune-up last week.",
    share_kind: "result", share_ref: id(501),
    share_snapshot: { horse_name: "Sample horse two", event_name: "Sample: Winter Series barrel race", class_name: "Open 1D", place: 1, time_text: "15.832", event_date: "2026-12-12" },
    tags: [horse(2, "Sample horse two")], comments: 6, reactions: { like: 22, congrats: 17 }, my_reaction: "congrats", reason: "You follow Casey Sample",
  }),
  post(3, P.jordan, 20, {
    body: "Slow work on the pattern today. Working on rating the first barrel without pulling.",
    media: [`${P.jordan.user_id}/${id(3)}/0-pattern.mp4`], audience: "followers", comments: 1, reactions: { like: 6 }, my_reaction: "like", reason: "You follow Jordan Sample",
  }),
  post(4, P.riley, 30, {
    body: "Entries for the Winter Series close Friday at 11 pm. The draw is posted Saturday morning. Stalls are limited, so book early.",
    share_kind: "event", share_ref: "44444444-4444-4444-8444-444444444444", share_snapshot: { name: "Sample: Winter Series barrel race", slug: "sample-winter-series", starts_on: "2026-12-19" },
    tags: [SERIES], reactions: { like: 9 }, reason: "You follow Sample Winter Barrel Series",
  }),
  post(7, P.dana, 40, {
    body: "Farrier day moved to Thursday at 8. Please have horses caught and in the barn by 7:45.", audience: "team",
    team_profile_id: FARM.id, team_name: FARM.name, reason: "Your farm team",
  }),
  post(5, ME_P, 50, {
    body: LONG, audience: "followers", tags: [horse(5, "SAMPLE BRISK ARROW (Rio)")],
    media: [`${ME}/${id(5)}/0-rio.jpg`, `${ME}/${id(5)}/1-trailer.jpg`, `${ME}/${id(5)}/2-arena.jpg`], reactions: { like: 3 },
  }),
  post(8, ME_P, 70, { body: "Selling two saddle pads, message me for the price and pictures.", hidden: true, hidden_reason: "spam" }),
];
const EVERYONE_ONLY = [
  post(6, P.taylor, 1, { body: "First time at the Abilene show today. The footing was great and the volunteers were so kind.", reactions: { like: 31, congrats: 12 }, comments: 8 }),
];
const COMMENTS = {
  [id(1)]: [
    { id: id(601), post_id: id(1), author: P.casey.user_id, author_name: "Casey Sample", author_member_no: 2102, body: "She's beautiful! How about Winter Rose since it's December?", created_at: ago(1.8), mine: false, hidden: false, hidden_reason: null },
    { id: id(602), post_id: id(1), author: ME, author_name: "Sample Rider", author_member_no: 1024, body: "Congratulations! Goldie always throws such pretty babies.", created_at: ago(1.2), mine: true, hidden: false, hidden_reason: null },
    { id: id(603), post_id: id(1), author: P.jordan.user_id, author_name: "Jordan Sample", author_member_no: 2103, body: "Great job on the foaling. That's a lot of leg on her.", created_at: ago(0.5), mine: false, hidden: false, hidden_reason: null },
  ],
};

const T = (n, who, extra) => ({ thread_id: id(700 + n), other_user: who.user_id, other_name: who.name, last_message_at: ago(1), preview: "", unread: 0, ...extra });
const THREADS = [
  T(1, P.dana, { preview: "Can you bring her Thursday morning for the shoeing? The farrier comes at 8.", last_message_at: ago(0.3), unread: 2 }),
  T(2, P.vet, { preview: "Coggins results are in. All negative. The paper is in your files.", last_message_at: ago(6) }),
  T(3, P.casey, { preview: "Congrats on the run! That turn on the second barrel was perfect.", last_message_at: ago(26) }),
  T(4, P.morgan, { preview: "Thank you for the tips on the pole pattern!", last_message_at: ago(48) }),
];
const msg = (n, mine, h, body) => ({ id: id(800 + n), mine, body, attachments: [], card: null, created_at: ago(h), hidden: false });
const MESSAGES = {
  [id(701)]: [
    msg(1, false, 26, "Hey, the farrier moved his day. Are you still wanting front shoes reset on Rio?"),
    msg(2, true, 25.5, "Yes please. And can he look at her left hind? She was a little short on it after the trailer ride."),
    msg(3, false, 25, "Will do. I'll have him check it and send you a photo."),
    msg(4, true, 3, "Thank you! How did the foal do last night?"),
    msg(5, false, 0.5, "Up and nursing. I posted pictures on the feed."),
    msg(6, false, 0.3, "Can you bring her Thursday morning for the shoeing? The farrier comes at 8."),
  ],
  [id(704)]: [msg(9, false, 50, "Hi! Thank you for the tips on the pole pattern!"), msg(10, true, 49, "You're welcome. Have fun at the show.")],
};
const card = (t) => {
  const p = PEOPLE.find((x) => x.user_id === t.other_user);
  return { thread_id: t.thread_id, other_id: p.user_id, other_name: p.name, other_member_no: p.no, i_follow: p.i_follow, follows_me: p.follows_me,
    blocked: false, can_message: p.minor ? "youth_rule" : "ok", other_read_at: ago(1) };
};

const NOTIFS = [
  { id: id(951), category: "safety", kind: "post_hidden", title: "An admin hid one of your posts", body: "It broke the rule on spam. You can delete it or ask us to look again.", link: `/posts/${id(8)}`, actor_name: null, actor_member_no: null, created_at: ago(0.7), read_at: null },
  { id: id(952), category: "messages", kind: "new_message", title: "New message", body: null, link: `/messages/${id(701)}`, actor_name: "Dana Sample", actor_member_no: 2101, created_at: ago(0.3), read_at: null },
  { id: id(953), category: "comments", kind: "new_comment", title: "New comment on your post", body: "Great job on the foaling. That's a lot of leg on her.", link: `/posts/${id(5)}`, actor_name: "Jordan Sample", actor_member_no: 2103, created_at: ago(0.5), read_at: null },
  { id: id(954), category: "follows", kind: "new_follower", title: "You have a new follower", body: null, link: "/members/2106", actor_name: "Taylor Sample", actor_member_no: 2106, created_at: ago(8), read_at: null },
  { id: id(955), category: "mentions", kind: "mentioned", title: "You were tagged in a post", body: null, link: `/posts/${id(2)}`, actor_name: "Casey Sample", actor_member_no: 2102, created_at: ago(5), read_at: ago(4) },
  { id: id(956), category: "reactions", kind: "new_reaction", title: "Someone reacted to your post", body: null, link: `/posts/${id(5)}`, actor_name: "Dana Sample", actor_member_no: 2101, created_at: ago(30), read_at: ago(29) },
  { id: id(957), category: "results_alerts", kind: "follow_alert", title: "New results: Sample Winter Barrel Series", body: "Open 1D results are posted.", link: "/results", actor_name: null, actor_member_no: null, created_at: ago(72), read_at: ago(70) },
];
const PREFS = [
  ["messages", true, true], ["follows", true, false], ["mentions", true, false], ["comments", true, false], ["reactions", true, false],
  ["results_alerts", true, false], ["invites", true, false], ["invite_reminders", false, false], ["reminders", true, false], ["safety", true, true], ["account", true, true],
].map(([category, in_app, email]) => ({ category, in_app, email }));
const MUTES = [{ target_kind: "member", target_id: P.riley.user_id, name: "Riley Sample", member_no: 2105, slug: null, created_at: ago(200) },
  { target_kind: "profile", target_id: SERIES.id, name: SERIES.name, member_no: null, slug: SERIES.slug, created_at: ago(400) }];
const HOLDERS = [
  { source: "barn", page_id: FARM.id, page_name: FARM.name, page_slug: FARM.slug, role: "client", since: ago(2000), opted_out: false },
  { source: "team", page_id: "10000000-0000-4000-8000-000000000009", page_name: "Sample Equine Vet Clinic", page_slug: "sample-equine-vet-clinic", role: "client", since: ago(900), opted_out: false },
];
let optedOut = false;
const NOTES = { [P.dana.user_id]: "Met at the Abilene show. Sells good coastal hay; call before noon." };

let mode = "normal";
const NAMES = new Set(["social_posts", "social_comments", "social_notifications", "social_unread_count", "social_relation", "social_follow_list", "follow_suggestions", "social_my_mutes",
  "dm_threads", "dm_thread_card", "dm_messages", "dm_mark_read", "dm_send", "dm_open", "dm_delete_message", "member_search", "member_profile",
  "note_list", "note_set", "my_notification_prefs", "who_has_me", "contact_optout_set", "notifications_mark_read", "report_item", "support_ticket_create", "profile_follow_count", "profile_followers"]);
const MISSING = Symbol("missing");
const FAIL = Symbol("fail");

function profileOf(p) {
  return { user_id: p.user_id, member_no: p.no, display_name: p.name, competes_as: null, roles: ["rider"], city: "Sample town", residence_state: "TX",
    photo_path: null, member_since: ago(5000), is_minor: Boolean(p.minor), followers: 48, following: 31, i_follow: Boolean(p.i_follow), connected: Boolean(p.follows_me && p.i_follow) };
}

function rpc(name, b) {
  const who = (uid) => (uid === ME ? ME_P : PEOPLE.find((x) => x.user_id === uid));
  if (name === "member_lookup") { const p = [ME_P, ...PEOPLE].find((x) => x.no === Number(b.p_member_no)); return p ? p.user_id : undefined; }
  if (name === "member_card") {
    const p = who(b.p_user);
    return p ? [{ user_id: p.user_id, member_no: p.no, display_name: p.name, roles: ["rider"], city: "Sample town", residence_state: "TX", photo_path: null }] : undefined;
  }
  if (!NAMES.has(name)) return undefined;
  if (mode === "missing") return MISSING;
  if (mode === "fail" && !["dm_mark_read"].includes(name)) return FAIL;
  const empty = mode === "empty";
  const all = [...EVERYONE_ONLY, ...FEED];
  switch (name) {
    case "social_posts": {
      if (b.p_scope === "post") return all.filter((p) => p.id === b.p_post);
      if (empty || b.p_before) return [];
      if (b.p_scope === "author") return all.filter((p) => p.author === b.p_author).map((p) => ({ ...p, reason: null }));
      if (b.p_scope === "everyone") return all.filter((p) => p.audience !== "team" || p.mine).map((p) => ({ ...p, reason: null })).sort((x, y) => y.created_at.localeCompare(x.created_at));
      return FEED;
    }
    case "social_comments": return COMMENTS[b.p_post] ?? [];
    case "social_notifications": return empty ? [] : NOTIFS;
    case "social_unread_count": return empty ? 0 : NOTIFS.filter((n) => !n.read_at).length;
    case "social_relation": {
      const p = who(b.p_user);
      return p ? [{ i_follow: Boolean(p.i_follow), follows_me: Boolean(p.follows_me), muted: p === P.riley, blocked: false, can_message: p.minor ? "youth_rule" : "ok" }] : [];
    }
    case "follow_suggestions":
      return empty ? [] : [{ kind: "profile", id: FARM.id, name: FARM.name, slug: FARM.slug, city: "Sample town", state: "TX", follows_you: false, shared: 2 },
        ...PEOPLE.filter((p) => !p.minor && !p.i_follow).map((p) => ({ kind: "member", id: p.user_id, name: p.name, slug: null, city: "Sample town", state: "TX", follows_you: Boolean(p.follows_me), shared: 1 }))];
    case "social_follow_list": {
      if (empty) return [];
      const rows = b.p_which === "followers"
        ? PEOPLE.filter((p) => !p.minor).map((p, i) => ({ kind: "member", id: p.user_id, name: p.name, member_no: p.no, slug: null, followed_at: ago(10 + i * 30) }))
        : [{ kind: "profile", id: FARM.id, name: FARM.name, member_no: null, slug: FARM.slug, followed_at: ago(20) },
          { kind: "animal", id: horse(3).id, name: "Sample horse three", member_no: null, slug: null, followed_at: ago(40) },
          ...PEOPLE.slice(0, 3).map((p, i) => ({ kind: "member", id: p.user_id, name: p.name, member_no: p.no, slug: null, followed_at: ago(60 + i * 30) }))];
      return rows;
    }
    case "social_my_mutes": return empty ? [] : MUTES;
    case "dm_threads": return empty ? [] : THREADS;
    case "dm_thread_card": { const t = THREADS.find((x) => x.thread_id === b.p_thread); return t ? [card(t)] : []; }
    case "dm_messages": return b.p_before ? [] : [...(MESSAGES[b.p_thread] ?? [])].reverse();
    case "dm_send": { (MESSAGES[b.p_thread] ??= []).push({ ...msg(Date.now() % 1000, true, 0, b.p_body), id: crypto.randomUUID() }); return crypto.randomUUID(); }
    case "dm_open": { const t = THREADS.find((x) => x.other_user === b.p_user); return t ? t.thread_id : id(701); }
    case "member_search": {
      const q = String(b.p_q ?? "").toLowerCase();
      return PEOPLE.filter((p) => !p.minor && (p.name.toLowerCase().includes(q) || String(p.no) === q))
        .map((p) => ({ user_id: p.user_id, member_no: p.no, display_name: p.name, roles: ["rider"], city: "Sample town", residence_state: "TX", photo_path: null }));
    }
    case "profile_follow_count": return empty ? 0 : 214;
    case "profile_followers": return empty ? [] : PEOPLE.filter((p) => !p.minor).map((p, i) => ({ user_id: p.user_id, name: p.name, member_no: p.no, followed_at: ago(15 + i * 40) }));
    case "member_profile": { const p = who(b.p_user); return p ? [profileOf(p)] : []; }
    case "note_list": return NOTES[b.p_id] ? [{ about_kind: "member", about_id: b.p_id, note: NOTES[b.p_id], updated_at: ago(30) }] : [];
    case "note_set": NOTES[b.p_id] = b.p_note; return null;
    case "my_notification_prefs": return PREFS;
    case "who_has_me": return empty ? [] : (optedOut ? [] : HOLDERS).map((h) => ({ ...h, opted_out: optedOut }));
    case "contact_optout_set": optedOut = Boolean(b.p_on); return optedOut ? HOLDERS.length : 0;
    case "support_ticket_create": return [{ id: crypto.randomUUID(), ticket_no: 1201, due_at: ago(-48) }];
    case "report_item": return "ok";
    default: return null;
  }
}

// REST tables the social screens write (and the few they read that no other sample answers).
function rest(req, url, body) {
  const table = url.pathname.slice("/rest/v1/".length);
  const q = url.searchParams;
  const single = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
  const out = (code, rows) => ({ code, body: single ? (Array.isArray(rows) ? rows[0] ?? null : rows) : rows });
  if (mode === "missing" && ["posts", "post_comments", "post_reactions", "follows", "mutes", "notification_prefs", "contact_optouts"].includes(table)) {
    return { code: 404, body: { code: "PGRST205", message: `Could not find the table horsegpt.${table}` } };
  }
  switch (table) {
    case "posts":
      if (req.method === "POST") {
        const newId = crypto.randomUUID();
        FEED.unshift(post(0, ME_P, 0, { id: newId, body: body.body ?? "", media: body.media ?? [], audience: body.audience ?? "everyone", share_kind: body.share_kind ?? null, share_ref: body.share_ref ?? null, share_snapshot: body.share_snapshot ?? null }));
        return out(201, [{ id: newId }]);
      }
      if (req.method === "DELETE") { const pid = (q.get("id") ?? "").replace(/^eq\./, ""); const i = FEED.findIndex((p) => p.id === pid); if (i >= 0) FEED.splice(i, 1); return { code: 204 }; }
      return undefined;
    case "post_tags": return req.method === "POST" ? out(201, []) : undefined;
    case "post_comments": {
      const pid = body?.post_id;
      if (req.method === "POST") { (COMMENTS[pid] ??= []).push({ id: crypto.randomUUID(), post_id: pid, author: ME, author_name: "Sample Rider", author_member_no: 1024, body: body.body, created_at: new Date().toISOString(), mine: true, hidden: false, hidden_reason: null }); return out(201, []); }
      if (req.method === "DELETE") return { code: 204 };
      return undefined;
    }
    case "post_reactions": {
      const pid = (q.get("post_id") ?? "").replace(/^eq\./, "") || body?.post_id;
      const p = [...EVERYONE_ONLY, ...FEED].find((x) => x.id === pid);
      const set = (k) => { if (!p) return; if (p.my_reaction) p.reactions[p.my_reaction] = Math.max(0, (p.reactions[p.my_reaction] ?? 1) - 1); p.my_reaction = k; if (k) p.reactions[k] = (p.reactions[k] ?? 0) + 1; };
      if (req.method === "PATCH") { if (p?.my_reaction) { set(body.kind); return out(200, [{ post_id: pid }]); } return out(200, []); }
      if (req.method === "POST") { set(body.kind); return out(201, []); }
      if (req.method === "DELETE") { set(null); return { code: 204 }; }
      return undefined;
    }
    case "follows": case "mutes":
      if (req.method === "GET") return out(200, []);
      return req.method === "POST" ? out(201, []) : { code: 204 };
    case "notification_prefs":
      if (req.method === "PATCH") {
        const cat = (q.get("category") ?? "").replace(/^eq\./, "");
        const pr = PREFS.find((x) => x.category === cat);
        if (pr) Object.assign(pr, { in_app: body.in_app, email: body.email });
        return out(200, pr ? [{ category: cat }] : []);
      }
      return req.method === "POST" ? out(201, []) : undefined;
    case "contact_optouts": return req.method === "GET" ? out(200, optedOut ? [{ all_businesses: true }] : []) : undefined;
    case "results":
      if (req.method === "GET" && (q.get("select") ?? "").includes("events(")) {
        return out(200, [{ id: id(501), place: 1, time_text: "15.832", horse_name: "Sample horse two", events: { name: "Sample: Winter Series barrel race", starts_on: "2026-12-12" }, classes: { name: "Open 1D" } }]);
      }
      return undefined;
    case "org_members":
      if (req.method === "GET") return out(200, [{ profile_id: FARM.id, profiles: { name: FARM.name } }]);
      return undefined;
    default: return undefined;
  }
}

// Flat sample "photos" (one color and a label), so the feed screenshots have pictures without real photos.
const COLORS = ["#C9B79C", "#9FB3A6", "#D8C7A8", "#B7A58C", "#A9BFC4", "#CDBFA4"];
function sampleSvg(name) {
  const n = [...name].reduce((a, c) => a + c.charCodeAt(0), 0);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"><rect width="800" height="600" fill="${COLORS[n % COLORS.length]}"/>` +
    `<path d="M0 430 L800 400 L800 600 L0 600 Z" fill="#8C7A5E" opacity=".35"/>` +
    `<text x="400" y="310" font-family="Inter, Arial, sans-serif" font-size="34" font-weight="600" fill="#14201F" text-anchor="middle">Sample photo: ${name.replace(/[^\w. -]/g, "")}</text></svg>`;
}

export function route(req, res, url, body, send) {
  if (url.pathname === "/__w5social") { mode = url.searchParams.get("mode") ?? "normal"; optedOut = false; send(res, 200, { mode }); return true; }
  if (url.pathname === "/storage/v1/object/sign/post-media") {
    send(res, 200, (body.paths ?? []).map((p) => ({ path: p, signedURL: `/w5social-sample/${encodeURIComponent(p.split("/").pop())}`, error: null })));
    return true;
  }
  if (url.pathname.startsWith("/storage/v1/w5social-sample/")) {
    res.writeHead(200, { "Content-Type": "image/svg+xml", "Access-Control-Allow-Origin": "*" });
    res.end(sampleSvg(decodeURIComponent(url.pathname.split("/").pop())));
    return true;
  }
  if (url.pathname.startsWith("/rest/v1/rpc/")) {
    const out = rpc(url.pathname.slice("/rest/v1/rpc/".length), body);
    if (out === undefined) return false;
    if (out === MISSING) send(res, 404, { code: "PGRST202", message: "Could not find the function (sample: not built yet)" });
    else if (out === FAIL) send(res, 500, { code: "XX000", message: "sample failure" });
    else send(res, 200, out);
    return true;
  }
  if (url.pathname.startsWith("/rest/v1/")) {
    if (mode === "fail" && ["posts", "post_comments", "post_reactions", "follows", "mutes"].includes(url.pathname.slice(9)) && req.method !== "GET") {
      send(res, 500, { code: "XX000", message: "sample failure" });
      return true;
    }
    const r = rest(req, url, body);
    if (!r) return false;
    send(res, r.code, r.body);
    return true;
  }
  return false;
}
