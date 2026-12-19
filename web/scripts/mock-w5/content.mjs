// Dev-only sample data for Wave 5 (content screens: news, sponsors, directory, jobs, coaching, services), used by
// scripts/mock-supabase.mjs through mock-w5/index.mjs. Return true when this handler answered the request.
// Made-up people ("... Sample"), businesses and feeds only. No real members, emails or phone numbers. Sample
// headlines link to example.test addresses, never to real publications.
//   GET /__w5content?mode=normal|empty|missing|fail[&admin=1][&teen=1]
//     switches every content function at once (for the state screenshots); admin=1 shows the admin sections,
//     teen=1 answers as an under-18 member (jobs: read only).
const ME = "00000000-0000-4000-8000-000000000001";
const id = (n) => `90000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ago = (h) => new Date(Date.now() - h * 3600_000).toISOString();
const dayOff = (d) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);

let mode = "normal";
let admin = false;
let teen = false;
const MISSING = Symbol("missing");
const FAIL = Symbol("fail");

// ---- news
const SOURCES = [
  { id: id(1), name: "Sample Horse Health Journal", kind: "publication", site_url: "https://news.example.test", feed_url: "https://news.example.test/feed/", topics: ["health", "general"], status: "ok", last_fetched_at: ago(0.2), last_ok_at: ago(0.2), last_error: null },
  { id: id(2), name: "Sample Barrel Racing Weekly", kind: "publication", site_url: "https://barrels.example.test", feed_url: "https://barrels.example.test/feed/", topics: ["barrel_racing", "rodeo", "western"], status: "ok", last_fetched_at: ago(0.4), last_ok_at: ago(0.4), last_error: null },
  { id: id(3), name: "Sample Barn Talk Podcast", kind: "podcast", site_url: "https://pod.example.test", feed_url: "https://pod.example.test/rss", topics: ["training", "general"], status: "ok", last_fetched_at: ago(0.3), last_ok_at: ago(0.3), last_error: null },
  { id: id(4), name: "Sample Dressage Notes", kind: "publication", site_url: "https://dressage.example.test", feed_url: "https://dressage.example.test/atom.xml", topics: ["dressage", "english"], status: "unchecked", last_fetched_at: null, last_ok_at: null, last_error: null },
  { id: id(5), name: "Sample Old Feed", kind: "publication", site_url: null, feed_url: "https://old.example.test/rss", topics: ["general"], status: "failing", last_fetched_at: ago(0.5), last_ok_at: ago(200), last_error: "The feed answered 404" },
];
const item = (n, src, h, title, summary, audio) => ({
  id: id(100 + n), title, link: `${src.site_url}/story-${n}`, published_at: ago(h), summary,
  audio_url: audio ? `${src.site_url}/episodes/${n}.mp3` : null, audio_type: audio ? "audio/mpeg" : null,
  source_id: src.id, source_name: src.name, source_kind: src.kind, site_url: src.site_url, topics: src.topics,
});
const [S1, S2, S3] = SOURCES;
const NEWS = [
  item(1, S1, 1, "Winter water: how much your horse really drinks when it's cold", "Horses drink less in freezing weather, which raises colic risk. Simple ways to keep water open and warm enough to drink."),
  item(2, S2, 3, "Sample Winter Series: first go results and what changed in the pattern", "The 1D was split by less than a tenth. Riders talk about the deeper ground at the first barrel."),
  item(3, S3, 5, "Episode 41: Calm horses in the alley, with a sample trainer", "A trainer explains slow, boring alley work and why it pays off at the show.", true),
  item(4, S1, 9, "Strangles: what the barn should do in the first 48 hours", "Separate, take temperatures twice a day, and call your vet. A plain checklist for boarding barns."),
  item(5, S2, 20, "Futurity nominations: deadlines coming up this month", "Check your nomination dates now. Late fees often double after the first deadline."),
  item(6, S1, 26, "Hoof care in mud season: thrush, abscesses and footing", "Clean, dry footing for part of each day helps more than any product. When to call the farrier early."),
  item(7, S3, 50, "Episode 40: Buying your first barrel horse", "What to ask, what to watch for on video, and why a vet check is worth the money.", true),
  item(8, S2, 80, "A very long headline to check wrapping: the sample regional finals in the spring will run three days with youth, open, and senior divisions and a new slack schedule", "x ".repeat(5) + "A long summary that runs right up to the three hundred letter limit to show how the card handles long text without breaking the layout on a narrow phone screen, which matters because most members read the news on their phones in the barn between chores and at the shows."),
];
let FOLLOWS = [{ kind: "topic", target: "health" }, { kind: "source", target: id(2) }];

// ---- sponsors
const SPONSORS = [
  { id: id(201), name: "Sample Feed and Tack Co.", blurb: "Hay, grain and supplements delivered to your barn every week across North Texas.", website: "https://feed.example.test", cta_label: "See delivery areas", status: "active", starts_on: null, ends_on: null, sort: 10 },
  { id: id(202), name: "Sample Trailer Works", blurb: "Trailer safety checks before show season: floors, tires, lights and brakes.", website: "https://trailers.example.test", cta_label: "Visit website", status: "active", starts_on: null, ends_on: dayOff(60), sort: 20 },
  { id: id(203), name: "Sample Paused Sponsor", blurb: null, website: "https://paused.example.test", cta_label: "Visit website", status: "paused", starts_on: null, ends_on: null, sort: 30 },
];
const EVENT_SPONSORS = [
  { id: id(211), name: "Sample Feed and Tack Co.", website: "https://feed.example.test", level: "Gold", thanks_text: "Added money in the open.", sort: 1, events: { id: id(220), name: "Sample: Winter Series barrel race", slug: "sample-winter-series", starts_on: dayOff(3) } },
  { id: id(212), name: "Sample Vet Clinic", website: null, level: "Arena", thanks_text: null, sort: 2, events: { id: id(220), name: "Sample: Winter Series barrel race", slug: "sample-winter-series", starts_on: dayOff(3) } },
  { id: id(213), name: "Sample Saddle Shop", website: "https://saddles.example.test", level: null, thanks_text: "Buckles for every 1D winner.", sort: 1, events: { id: id(221), name: "Sample Spring Futurity", slug: "sample-spring-futurity", starts_on: dayOff(40) } },
];

// ---- directory
const dir = (n, name, kind, city, state, km, extra) => ({
  id: id(300 + n), slug: `sample-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}`, name, page_kind: "business",
  service_kind: kind, city, state, photo_path: null, verified: false, about: null, distance_km: km, saved: false, ...extra,
});
const DIR = [
  dir(1, "Sample Equine Vet Clinic", "vet", "Weatherford", "TX", 4, { verified: true, about: "Ambulatory and clinic care, lameness exams, Coggins and health papers. After-hours emergencies for clients." }),
  dir(2, "Sample Hoof Care", "farrier", "Aledo", "TX", 12, { about: "Trims, keg and corrective shoeing for performance horses." }),
  dir(3, "Sample Creek Boarding", "boarding_barn", "Granbury", "TX", 31, { page_kind: "farm", about: "Stalls with runs, daily turnout, covered arena and a round pen." }),
  dir(4, "Sample Performance Training", "trainer", "Stephenville", "TX", 58, { page_kind: "trainer", saved: true }),
  dir(5, "Sample Hauling", "hauler", "Abilene", "TX", null, { about: "Box stall hauling to shows across Texas, Oklahoma and New Mexico." }),
  dir(6, "Sample Feed Barn With A Very Long Business Name That Keeps Going To Check Wrapping", "feed_store", "Mineral Wells", "TX", 40),
];
const MY_PAGES = [
  { id: id(351), name: "Cedar Draw Performance Horses", slug: "cedar-draw-performance-horses", kind: "farm", service_kind: "boarding_barn", city: "Weatherford", state: "TX", lat: 32.76, lng: -97.8 },
  { id: id(352), name: "Sample Lesson Program", slug: "sample-lesson-program", kind: "trainer", service_kind: null, city: null, state: null, lat: null, lng: null },
];

// ---- jobs
const job = (n, title, kind, city, state, h, extra) => ({
  id: id(400 + n), title, kind, discipline: null, city, state, pay_text: null, housing: false, expires_on: dayOff(25), status: "open",
  created_at: ago(h), poster_name: "Dana S.", page_name: null, page_slug: null, mine: false, contacts: null, ...extra,
});
const JOBS = [
  job(1, "Working student, reining barn", "working_student", "Whitesboro", "TX", 3, { discipline: "Reining", pay_text: "Lessons, board for one horse, small weekly pay", housing: true, page_name: "Cedar Draw Performance Horses", page_slug: "cedar-draw-performance-horses" }),
  job(2, "Show season groom", "seasonal", "Ocala", "FL", 20, { discipline: "Hunters and jumpers", pay_text: "$700 a week plus travel" }),
  job(3, "Morning barn help, weekends", "part_time", "Weatherford", "TX", 30, { pay_text: "$15 an hour", poster_name: "Casey S." }),
  job(4, "Assistant trainer for a barrel horse program with a long title to check how the card wraps on a phone", "full_time", "Stephenville", "TX", 72, { discipline: "Barrel racing" }),
];
const MY_JOBS = [
  job(11, "Feed and turnout, evenings", "part_time", "Weatherford", "TX", 26, { mine: true, contacts: 2, poster_name: "Sample R." }),
  job(12, "Summer camp counselor (horse care)", "seasonal", "Weatherford", "TX", 400, { mine: true, contacts: 0, status: "filled", poster_name: "Sample R." }),
];
const JOB_TEXT = "We have twelve reining horses in training and need a working student who can ride two or three a day, help with feeding, " +
  "turnout and stall cleaning, and travel to two or three shows a month.\n\nYou get two lessons a week, board for one horse, and a small weekly payment. " +
  "A room in the barn apartment is included. Must be comfortable with young horses and able to lift 50 lb feed bags.";

// ---- coaching
const LOG_MINE = id(501);
const LOG_COACH = id(502);
const COACHING = [
  { log_id: LOG_COACH, role: "coach", on_date: dayOff(-1), what: "Pattern work, slow", horse_name: null, other_names: "Jordan S.", comments: 1, last_comment_at: ago(2), shared_at: ago(20) },
  { log_id: LOG_MINE, role: "rider", on_date: dayOff(-2), what: "Pattern 4 practice", horse_name: "SAMPLE BRISK ARROW (Rio)", other_names: "Dana S.", comments: 3, last_comment_at: ago(5), shared_at: ago(30) },
  { log_id: id(503), role: "rider", on_date: dayOff(-9), what: "Lead changes", horse_name: "Sample horse two", other_names: null, comments: 0, last_comment_at: null, shared_at: ago(200) },
];
const COMMENTS = {
  [LOG_MINE]: [
    { id: id(511), at_ms: 4000, body: "Nice and soft into the first barrel. Keep your eyes up.", author_name: "Dana S.", mine: false, from_rider: false, created_at: ago(6) },
    { id: id(512), at_ms: 12500, body: "Here she drops her shoulder. Lift your inside hand a little earlier and sit back.", author_name: "Dana S.", mine: false, from_rider: false, created_at: ago(5.5) },
    { id: id(513), at_ms: 13000, body: "Thank you! I felt that too. Will try it on Thursday.", author_name: "Sample R.", mine: true, from_rider: true, created_at: ago(5) },
  ],
  [LOG_COACH]: [
    { id: id(514), at_ms: 8000, body: "Good rate here.", author_name: "Sample R.", mine: true, from_rider: false, created_at: ago(2) },
  ],
};

// ---- services
let REQUESTS = [
  { id: id(601), kind: "entry_service", ticket_id: id(611), ticket_no: 1187, subject: "Entry service: Sample Winter Series barrel race", status: "waiting", due_at: ago(-20), created_at: ago(30) },
  { id: id(602), kind: "custom_software", ticket_id: id(612), ticket_no: 1102, subject: "Custom software: Sample Barrel Association", status: "closed", due_at: ago(200), created_at: ago(400) },
];

function rpc(name, b) {
  const empty = mode === "empty";
  const known = ["news_feed", "directory_search", "directory_save", "job_list", "job_get", "job_contact", "job_report", "coaching_list",
    "coaching_log", "coaching_comments", "coaching_share", "service_request_create", "my_service_requests", "sponsors_allowed", "is_confirmed_adult",
    "svc_news_claim", "svc_news_ingest"];
  if (!known.includes(name)) return undefined;
  if (mode === "missing" && name !== "sponsors_allowed") return MISSING;
  if (mode === "fail" && !["sponsors_allowed", "is_confirmed_adult"].includes(name)) return FAIL;
  switch (name) {
    case "news_feed": {
      if (empty || b.p_before) return [];
      let rows = NEWS;
      if (b.p_topic) rows = rows.filter((r) => r.topics.includes(b.p_topic));
      if (b.p_source) rows = rows.filter((r) => r.source_id === b.p_source);
      if (b.p_scope === "following") rows = rows.filter((r) => FOLLOWS.some((f) => (f.kind === "source" && f.target === r.source_id) || (f.kind === "topic" && r.topics.includes(f.target))));
      return rows;
    }
    case "svc_news_claim": return [];
    case "svc_news_ingest": return 0;
    case "sponsors_allowed": return mode !== "missing";
    case "is_confirmed_adult": return !teen;
    case "directory_search": {
      if (empty) return [];
      const q = String(b.p_q ?? "").toLowerCase();
      let rows = DIR.filter((r) => (!b.p_kind || r.service_kind === b.p_kind) && (!b.p_state || r.state === b.p_state)
        && (!b.p_city || r.city.toLowerCase() === String(b.p_city).toLowerCase()) && (q.length < 2 || `${r.name} ${r.about ?? ""}`.toLowerCase().includes(q)));
      if (b.p_lat != null) rows = [...rows].sort((x, y) => (x.distance_km ?? 1e9) - (y.distance_km ?? 1e9));
      else rows = rows.map((r) => ({ ...r, distance_km: null }));
      return rows;
    }
    case "directory_save": { const d = DIR.find((r) => r.id === b.p_profile); if (d) d.saved = true; return id(399); }
    case "job_list": {
      if (empty || b.p_before) return [];
      if (b.p_mine) return MY_JOBS;
      const q = String(b.p_q ?? "").toLowerCase();
      return JOBS.filter((j) => (!b.p_kind || j.kind === b.p_kind) && (!b.p_state || j.state === b.p_state) && (q.length < 2 || j.title.toLowerCase().includes(q)));
    }
    case "job_get": {
      const j = [...JOBS, ...MY_JOBS].find((x) => x.id === b.p_id);
      if (!j) return [];
      return [{ ...j, description: JOB_TEXT, min_age: 18, reported: false, can_contact: j.mine ? "own" : teen ? "minor" : j.id === id(403) ? "contacted" : "ok" }];
    }
    case "job_contact": return id(701);
    case "job_report": return "ok";
    case "coaching_list": return empty ? [] : COACHING;
    case "coaching_log": {
      const r = COACHING.find((x) => x.log_id === b.p_log);
      if (!r) return [];
      const rider = r.role === "rider";
      return [{ log_id: r.log_id, role: r.role, on_date: r.on_date, kind: "ride", what: r.what, minutes: 40,
        notes: rider ? "Late lead change after the second barrel. She felt tight in the back today." : null,
        video_path: `user/${ME}/coaching/sample.mp4`, horse_name: r.horse_name, rider_name: rider ? "Sample R." : r.other_names,
        share_note: "Watch my second barrel, I think I'm pulling too early.",
        coaches: rider ? (r.other_names ? [{ share_id: id(521), name: r.other_names, shared_at: r.shared_at }] : []) : null }];
    }
    case "coaching_comments": return COMMENTS[b.p_log] ?? [];
    case "coaching_share": return id(521);
    case "service_request_create": {
      const t = { id: crypto.randomUUID(), kind: b.p_kind, ticket_id: crypto.randomUUID(), ticket_no: 1200 + REQUESTS.length, subject: `${b.p_kind === "entry_service" ? "Entry service" : "Custom software"}: ${b.p_subject}`, status: "open", due_at: ago(-48), created_at: new Date().toISOString() };
      REQUESTS = [t, ...REQUESTS];
      return [{ request_id: t.id, ticket_id: t.ticket_id, ticket_no: t.ticket_no, due_at: t.due_at }];
    }
    case "my_service_requests": return empty ? [] : REQUESTS;
    default: return undefined;
  }
}

const TABLES = ["news_sources", "news_follows", "sponsors", "event_sponsors", "job_posts", "training_logs", "video_comments", "video_shares"];
function rest(req, url, body) {
  const table = url.pathname.slice("/rest/v1/".length);
  const q = url.searchParams;
  const single = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
  const out = (code, rows) => ({ code, body: single ? (Array.isArray(rows) ? rows[0] ?? null : rows) : rows });
  if (table === "admins" && admin && req.method === "GET") return out(200, [{ user_id: ME }]);
  // my own business pages (directory listing, jobs "post for")
  if (table === "profiles" && req.method === "GET" && (q.get("kind") ?? "").startsWith("in.(") && (q.get("owner_id") ?? "") === `eq.${ME}`) {
    if (mode === "missing") return { code: 404, body: { code: "PGRST205", message: "Could not find the table" } };
    return out(200, mode === "empty" ? [] : MY_PAGES);
  }
  if (table === "profiles" && req.method === "PATCH" && (q.get("id") ?? "").startsWith(`eq.${id(35)}`)) {
    const p = MY_PAGES.find((x) => `eq.${x.id}` === q.get("id"));
    if (p) Object.assign(p, body);
    return out(200, p ? [p] : []);
  }
  if (!TABLES.includes(table)) return undefined;
  if (mode === "missing") return { code: 404, body: { code: "PGRST205", message: `Could not find the table horsegpt.${table}` } };
  if (mode === "fail" && table !== "event_sponsors") return { code: 500, body: { code: "XX000", message: "sample failure" } };
  switch (table) {
    case "news_sources":
      if (req.method === "GET") return out(200, admin ? SOURCES : SOURCES.filter((s) => s.status === "ok"));
      if (req.method === "POST") { const s = { id: crypto.randomUUID(), status: "unchecked", last_fetched_at: null, last_ok_at: null, last_error: null, topics: [], ...body }; SOURCES.push(s); return out(201, [{ id: s.id }]); }
      if (req.method === "PATCH") { const s = SOURCES.find((x) => `eq.${x.id}` === q.get("id")); if (s) Object.assign(s, body); return out(200, s ? [s] : []); }
      return undefined;
    case "news_follows":
      if (req.method === "GET") return out(200, mode === "empty" ? [] : FOLLOWS);
      if (req.method === "POST") { FOLLOWS.push({ kind: body.kind, target: body.target }); return out(201, []); }
      if (req.method === "DELETE") { FOLLOWS = FOLLOWS.filter((f) => !(`eq.${f.kind}` === q.get("kind") && `eq.${f.target}` === q.get("target"))); return { code: 204 }; }
      return undefined;
    case "sponsors":
      if (req.method === "GET") return out(200, mode === "empty" ? [] : admin && !(q.get("status") ?? "").startsWith("eq.") ? SPONSORS : SPONSORS.filter((s) => s.status === "active"));
      if (req.method === "POST") { SPONSORS.push({ id: crypto.randomUUID(), status: "active", sort: 100, blurb: null, starts_on: null, ends_on: null, ...body }); return out(201, []); }
      if (req.method === "PATCH") { const s = SPONSORS.find((x) => `eq.${x.id}` === q.get("id")); if (s) Object.assign(s, body); return out(200, s ? [s] : []); }
      return undefined;
    case "event_sponsors":
      if (mode === "fail") return { code: 500, body: { code: "XX000", message: "sample failure" } };
      return req.method === "GET" ? out(200, mode === "empty" ? [] : EVENT_SPONSORS) : undefined;
    case "job_posts":
      if (req.method === "POST") return out(201, [{ id: MY_JOBS[0].id }]);
      if (req.method === "PATCH") { const j = MY_JOBS.find((x) => `eq.${x.id}` === q.get("id")); if (j && body.status) j.status = body.status; return out(200, []); }
      if (req.method === "DELETE") return { code: 204 };
      return undefined;
    case "training_logs": return req.method === "POST" ? out(201, [{ id: LOG_MINE }]) : undefined;
    case "video_comments":
      if (req.method === "POST") { (COMMENTS[body.training_log_id] ??= []).push({ id: crypto.randomUUID(), at_ms: body.at_ms, body: body.body, author_name: "Sample R.", mine: true, from_rider: body.training_log_id === LOG_MINE, created_at: new Date().toISOString() }); return out(201, []); }
      return undefined;
    case "video_shares": return req.method === "PATCH" ? out(200, []) : undefined;
    default: return undefined;
  }
}

// A plain sample "video": a short silent WebM isn't available offline, so the player shows its own fallback.
export function route(req, res, url, body, send) {
  if (url.pathname === "/__w5content") {
    mode = url.searchParams.get("mode") ?? "normal";
    admin = url.searchParams.get("admin") === "1";
    teen = url.searchParams.get("teen") === "1";
    send(res, 200, { mode, admin, teen });
    return true;
  }
  if (url.pathname === "/storage/v1/object/sign/care-files/" + `user/${ME}/coaching/sample.mp4`) {
    send(res, 200, { signedURL: "/object/sign/care-files/sample.mp4?token=sample" });
    return true;
  }
  if (url.pathname.startsWith("/storage/v1/object/care-files/") && req.method === "POST") {
    send(res, 200, { Id: crypto.randomUUID(), Key: url.pathname.slice("/storage/v1/object/".length) });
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
    const r = rest(req, url, body);
    if (!r) return false;
    send(res, r.code, r.body);
    return true;
  }
  return false;
}
