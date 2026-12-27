// Test-only stand-ins for the AI model and the horse registry, so the click-through tests are repeatable. Never in production.
import http from "node:http";
import https from "node:https";
import { readFileSync } from "node:fs";
import { normName } from "../src/features/uploads-documents/domain/extract-core.ts";
import { exampleContext, exampleExtractions } from "../src/features/uploads-documents/domain/extract-example.ts";
import { weatherRoute } from "./mock-riding.mjs";
import { LONG_SHOWS, RUN_READS, TWO_SPORTS_RIDER } from "./mock-run-counts.mjs";
import { wave4Registry } from "./mock-wave4/index.mjs";

// The worked example (SAMPLE NOBLE GROVE's paper, MORNING MESA's Equistat PDF) for smart uploads:
// what the model "reads" from each file and what the registry returns for each name.
const EX = JSON.parse(readFileSync(new URL("../tests/fixtures/extracted-example.json", import.meta.url), "utf8"));
const [PAPER, REPORT] = exampleExtractions(EX).map((e) => e.read);
const CTX = exampleContext(EX);
const PED_FOR = new Map(Object.entries(CTX.foals).flatMap(([parent, list]) => list.map((f) => [f.horse_id, parent])));
const fileReadFor = (msgs) => {
  const text = JSON.stringify(msgs);
  if (/\.pdf|application\/pdf|Text of the PDF/i.test(text)) return REPORT;
  return PAPER;
};

// Business directory (fake listings for tests; public fields only, like the real lookup)
const BUSINESSES = [
  { listing_id: "mock-1", slug: "double-m-stables-abc123", name: "Double M Stables", type_label: "Horse boarding stable", page_kind: "farm",
    disciplines: ["Barrel racing", "Boarding"], city: "Dallas", state: "TX", website: "https://dmstables.example",
    phone: "(555) 123-4567", phones: ["(555) 123-4567"], emails: ["info@dmstables.example"], address: "12 Main St, Dallas, TX 75001",
    hours: "Mon to Sat 8am to 6pm", links: { facebook: ["https://facebook.com/dmstables"] }, description: "Boarding and barrel racing lessons.",
    google_rating: 4.7, google_reviews: 52, closed: false, google_as_of: "2026-06-30", services: ["Boarding", "Lessons"],
    people: [{ name: "Jane Roe", role: "Owner" }], lat: 32.78, lng: -96.8, geo_precision: "street", main_type: "boarding_barn" },
  { listing_id: "mock-2", slug: "lone-star-feed-def456", name: "Lone Star Feed", type_label: "Feed store", page_kind: "business",
    disciplines: ["Feed and tack"], city: "Fort Worth", state: "TX", website: null,
    phone: null, phones: [], emails: [], address: null, hours: null, links: {}, description: null,
    google_rating: null, google_reviews: null, closed: false, google_as_of: null, services: ["Feed"], people: [], lat: 32.75, lng: -97.33, geo_precision: "town", main_type: "feed_store" },
];
// Distance in km between two map points (the directory search's near-me radius and the map box use these pins).
const kmBetween = (a, b) => {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
const HORSE = { horse_id: "39616", name: "SAMPLE DUSTY ECHO", breed: "QUARTER HORSE", sex: null, color: "SORREL", foaled: "2016", reg_no: null, source_url: null };
const PEDIGREE = [
  ["1", "S", "SAMPLE HIGH GROVE", "QUARTER HORSE"], ["1", "D", "SAMPLE PRAIRIE HOLLOW", "QUARTER HORSE"],
  ["2", "SS", "SAMPLE LONE CREEK", "QUARTER HORSE"], ["2", "SD", "SAMPLE KEEN GROVE", "QUARTER HORSE"],
  ["2", "DS", "SAMPLE KEEN DRIFTER", "QUARTER HORSE"], ["2", "DD", "SAMPLE DUSTY FALCON", "QUARTER HORSE"],
].map(([gen, path, ancestor_name, ancestor_breed]) => ({ gen, path, ancestor_name, ancestor_breed, ancestor_color: null, ancestor_foaled: null, ancestor_sex: null }));

// Second sample horse with three generations (the pedigree from the approved horse-page mockup).
const ACRES = { horse_id: "5447175", name: "SAMPLE BRISK ARROW", breed: "QUARTER HORSE", sex: "MARE", color: "SORREL", foaled: "2010", reg_no: "5447175", source_url: null };
const ACRES_PED = [
  ["S", "SAMPLE DUSTY ARROW", "SORREL", "1991"], ["D", "SAMPLE AMBER CREEK", "SORREL", "1993"],
  ["SS", "SAMPLE PRAIRIE ARROW", "CHESTNUT", "1981"], ["SD", "SAMPLE DUSTY CREEK", "SORREL", "1978"], ["DS", "SAMPLE QUIET ECHO", "SORREL", "1976"], ["DD", "SAMPLE SILVER BLAZE", "SORREL", "1978"],
  ["SSS", "SAMPLE JADE HOLLOW", "SORREL", "1975"], ["SSD", "SAMPLE FROSTY GROVE", "SORREL", "1964"], ["SDS", "SAMPLE RUSTY BLAZE", "SORREL", "1969"], ["SDD", "SAMPLE IRON FALCON", "PALOMINO", "1968"],
  ["DSS", "SAMPLE QUIET BLAZE", "CHESTNUT", "1956"], ["DSD", "SAMPLE AMBER JUBILEE", "SORREL", "1967"], ["DDS", "SAMPLE NOBLE FALCON", "SORREL", "1959"], ["DDD", "SAMPLE BRISK CREEK", "BAY", "1973"],
].map(([path, ancestor_name, ancestor_color, ancestor_foaled]) => ({ gen: String(path.length), path, ancestor_name, ancestor_breed: "QUARTER HORSE", ancestor_color, ancestor_foaled, ancestor_sex: null }));
const ACRES_FOALS = [
  { horse_id: "900001", name: "SAMPLE FOAL BY ACRES", breed: "QUARTER HORSE", foaled: "2016", parent: "D" },
  { horse_id: "900002", name: "SAMPLE SECOND FOAL", breed: "QUARTER HORSE", foaled: "2018", parent: "D" },
];

// Event flyer import (Wave 3): what the model "reads" from any flyer the tests send.
const FLYER = {
  is_event_flyer: true, name: "Cedar Draw Spring Barrel Bash", kind: "jackpot", starts_on: "2027-04-17", ends_on: "2027-04-18",
  venue: "Cedar Draw Arena", city: "Weatherford", state: "TX", entries_close: "2027-04-10", payment_link: "https://example.org/pay",
  contact: "Show office (817) 555-0100", about: "Two-day open barrel jackpot with youth and senior classes. Stalls and RV hookups on site.",
  stall_price: 35, rv_price: 40,
  classes: [
    { name: "Open 4D", entry_fee: 50, added_money: 1000, starts: "Sat 10 AM" },
    { name: "Youth 3D", entry_fee: 25, added_money: null, starts: "Sat 9 AM" },
    { name: "Senior 3D", entry_fee: 30, added_money: 250, starts: "Sun 10 AM" },
  ],
};

// Results lookups (Wave 3): canned answers in the same shape as the real functions.
const RR = JSON.parse(readFileSync(new URL("../tests/fixtures/results-read.json", import.meta.url), "utf8"));
const NAMES = JSON.parse(readFileSync(new URL("../tests/fixtures/name-pages.json", import.meta.url), "utf8"));
/** A made-up horse with six timed barrel runs, the newest at the sample show's winning time. */
const REGULAR = Array.from({ length: 6 }, (_, i) => ({ ...RR.horse_barrel[0], event_date: `2024-0${6 - i}-01`, event_ref: `regular-${i}`, horse: "SAMPLE REGULAR", horse_ref: "sample regular", place: "4", money: null, time_sec: 14.873 + i }));
/** A made-up finals board: 20 riders, $1,000 apart. */
const WPRA_BOARD = Array.from({ length: 20 }, (_, i) => ({ ...RR.standings[0], rank: i + 1, kind: "rider", ref: `sample rider ${i + 1}`, name: `Sample Rider ${i + 1}`, money: (30 - i) * 1000, results: 10 }));
function resultsRead(fn, b) {
  if (RUN_READS[fn]) return RUN_READS[fn](b);
  const has = (v, re) => re.test(String(v ?? ""));
  switch (fn) {
    case "horsegpt_results_find": return has(b.p_q, /^.{0,1}$/) ? [] : RR.find.filter((h) => h.name.toLowerCase().startsWith(String(b.p_q).toLowerCase().trim()));
    case "horsegpt_results_for": return b.p_offset ? [] : b.p_ref === "two-sports-rider" ? TWO_SPORTS_RIDER : b.p_ref === "sample regular" ? REGULAR : b.p_src === "prca" ? RR.rider_prca : b.p_src === "barrel" ? RR.horse_barrel : [];
    case "horsegpt_events_find": return RR.events.filter((e) => (!b.p_q || e.name.toLowerCase().includes(String(b.p_q).toLowerCase()))
      && (!b.p_discipline || (b.p_discipline === "reining" ? e.src === "equine" : b.p_discipline === "barrel_racing" ? e.src !== "equine" : false)));
    case "horsegpt_event_get": return [...RR.events, ...LONG_SHOWS].filter((e) => e.src === b.p_src && e.ref === b.p_ref).map((e) => ({ ...e, venue: null }));
    case "horsegpt_event_details": return b.p_src === "barrel" && b.p_ref === "962" ? NAMES.event_details : [];
    case "horsegpt_events_at": return NAMES.events_at.filter((e) => [e.producer, e.venue, `${e.city}, ${e.state}`].includes(b.p_name));
    case "horsegpt_result_leaders": return b.p_skip.includes("non member") ? Array.from({ length: 12 }, (_, i) => ({ ref: `sample ${b.p_kind} ${i + 1}`, name: `Sample ${b.p_kind} ${i + 1}`, runs: 900 - 10 * i, class_results: 950 - 10 * i, money: 120000 - 5000 * Math.min(i, 9), first_date: "2008-03-03", last_date: "2024-06-01", covered: ["rider", "horse"].includes(b.p_kind) ? 1 : 0.653 })).slice(0, b.p_limit) : [];
    case "horsegpt_arena_leaders": return [1, 2, 3].map((i) => ({ ref: `sample ${b.p_kind} ${i}`, name: `Sample ${b.p_kind} ${i}`, runs: 40 - i, last_date: "2024-06-01" }));
    case "horsegpt_source_latest": return [{ src: "barrel", latest: new Date().toISOString().slice(0, 10), events: 24000 }, { src: "prca", latest: "2024-07-20", events: 9000 }];
    case "horsegpt_standings_boards": return RR.boards;
    case "horsegpt_standings": return b.p_board === "barrel_horses" ? RR.standings : b.p_board === "wpra_barrels" ? WPRA_BOARD : [];
    case "horsegpt_disciplines": return RR.disciplines;
    case "horsegpt_programs_find": return RR.programs;
    case "horsegpt_program_items": return b.p_slug === "bfa" ? RR.program_items : [];
    case "horsegpt_sales_find": return has(b.p_q, /sample sire bold|hip 12/i) ? RR.sales : [];
    case "horsegpt_sire_progeny": return has(b.p_sire, /sample rusty drifter/i) ? RR.progeny : [];
    case "horsegpt_incentive_payouts": return has(b.p_horse, /sample quick dash/i) || has(b.p_sire, /sample rusty drifter/i) ? RR.payouts : [];
    default: return null;
  }
}

// The chat asks for Spanish when the member picked Español: answer with a fixed Spanish reply.
const wantsSpanish = (body) => JSON.stringify(body.messages ?? []).includes("Answer in Spanish");
const spanish = (src) => `SAMPLE DUSTY ECHO es un **caballo Cuarto de Milla** nacido en 2016 [${src}]. Su padre es SAMPLE HIGH GROVE y su madre es SAMPLE PRAIRIE HOLLOW [${src}].\n\n<<follow-ups>> ¿Quiénes son sus abuelos? | ¿Tiene potros registrados?`;

// Video and photo AI (lib/vision): one fixed, valid answer per kind, picked by the marker line in the prompt.
const VISION = {
  coggins: { is_coggins: true, horse_name: "TEST HORSE", test_date: "2026-11-02", expires_on: "", result: "Negative", lab: "TEST Lab", accession_no: "TEST-123456", vet_name: "Dr. Test Vet", notes: "" },
  ride: { summary: "A steady, forward ride. Your horse stays relaxed and you keep a soft contact.", went_well: ["Even rhythm on the straight", "Eyes up through the turn"],
    work_on: [{ title: "Sit deeper in the turn", why: "Your weight tips forward as you turn.", try_this: "Ride circles at a walk, keeping your belt buckle up." },
      { title: "Quieter hands", why: "Your hands rise when you ask for speed.", try_this: "Hold a short crop under both thumbs for a few laps." },
      { title: "Straighter approach", why: "The horse drifts out before the turn.", try_this: "Set two cones as a gate on the line in." }],
    rider_position: ["Heels down and steady", "Shoulders a little ahead of the hips"], horse_notes: ["Ears forward and willing", "Good push from behind"],
    frames: [{ frame: 1, note: "Nice straight start, eyes up." }, { frame: 2, note: "Hands lift here: keep them low." }], retake_tips: [] },
  gait: { summary: "The trot looks even in most frames. In picture 2 the head is higher than in picture 1.", symmetry: "Steps look similar in length on both sides in these frames.",
    head_nod: "A small head lift may show in picture 2.", hip_hike: "Nothing clear in these frames.", frames: [{ frame: 1, note: "Trotting away, both hind legs reach evenly." }, { frame: 2, note: "Head a little higher here." }],
    call_vet_if: ["The horse won't put weight on a leg", "You find heat or swelling"], tell_your_vet: "I filmed a trot away and back on hard ground today. The head looked a little higher in one part of the clip.", retake_tips: [] },
  hoof: { summary: "The hoof looks fairly balanced side to side in these photos.", views: [{ view: "Bottom of the hoof", notes: ["Frog looks full and healthy", "Small chip at the toe"] }],
    balance: "Looks fairly even side to side.", angles: "Hoof and pastern look close to in line.", flares_and_cracks: ["A small flare on the outside wall"], ask_your_farrier: ["Is the outside flare something to address at the next trim?"], retake_tips: [] },
  saddle: { summary: "The saddle sits behind the shoulder and looks fairly level.", bridging: "No clear gap in the middle in this photo.", wither_clearance: "Looks like about two fingers of clearance.",
    level_seat: "The lowest point of the seat looks to be in the middle.", other: [], ask_your_fitter: ["Is the tree width right for this horse's withers?"], retake_tips: [] },
  conformation: { summary: "A well-balanced horse with a strong hip.", strengths: ["Strong hindquarters", "Good length of neck"], watch_points: ["Slightly long back"],
    by_area: [{ area: "Hip", note: "Deep and well-muscled." }, { area: "Legs", note: "Look straight from this angle." }], caveat: "Photos depend on angle and how the horse stands.", retake_tips: [] },
  body_condition: { score: 5, sure: "likely", by_area: [{ area: "Ribs", note: "Can't see ribs, likely can feel them." }, { area: "Tailhead", note: "Fat around the tailhead feels spongy-looking." },
    { area: "Neck", note: "Blends smoothly into the body." }, { area: "Withers", note: "Rounded over the top." }, { area: "Loin", note: "Back is level." }, { area: "Behind the shoulder", note: "Blends smoothly." }],
    reasoning: "The horse looks moderate: smooth lines, level back, ribs not visible.", next_steps: ["Feel the ribs and crest by hand to check", "Check again in 4 weeks"],
    caveat: "A photo can't feel fat cover.", retake_tips: [] },
  breed: { breeds: [{ name: "Quarter Horse", sure: "likely", why: "Muscular hindquarters and short back." }], color: { name: "Sorrel", sure: "likely", why: "Red coat with a matching mane and tail." },
    markings: "A star and one hind sock.", caveat: "Only papers or a DNA test can prove breed.", retake_tips: [] },
  markings: { color: "Sorrel", face: ["Star"], legs: [{ leg: "Left hind", marking: "Sock" }], other: [], matches: [{ horse_number: 1, sure: "likely", why: "Sorrel with a star, like the markings on file." }],
    caveat: "Markings can match more than one horse.", retake_tips: [] },
};

function json(res, code, body) { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); }

// The same two-step answer, streamed the way OpenAI-style servers stream (server-sent events).
// Tests can ask for any tool call by writing "MOCKTOOL name {json}" in the chat message; the reply then just points at the button.
function markedTool(body) {
  const last = [...(body.messages ?? [])].reverse().find((m) => m.role === "user");
  const text = typeof last?.content === "string" ? last.content : JSON.stringify(last?.content ?? "");
  // The message can arrive as plain text or JSON-encoded (quotes escaped), so accept both.
  const m = /MOCKTOOL (\w+) (\{.*?\})(?=\s|$|"|\\")/s.exec(text);
  if (!m) return null;
  for (const raw of [m[2], m[2].replace(/\\"/g, '"')]) {
    try { return { name: m[1], args: JSON.parse(raw) }; } catch { /* try the next form */ }
  }
  return null;
}

function streamReply(res, body) {
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
  const chunk = (delta, finish = null) =>
    res.write(`data: ${JSON.stringify({ id: "mock", object: "chat.completion.chunk", created: 0, model: body.model, choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
  const toolMsgs = (body.messages ?? []).filter((m) => m.role === "tool");
  const marked = markedTool(body);
  if (marked && toolMsgs.length) {
    const words = "Here is the button for that. Check the screen it opens, then tap the send button there.\n\n<<follow-ups>> What else can I do? | Show me the order of go".split(/(?<= )/);
    let n = 0;
    const t = setInterval(() => {
      if (n < words.length) { chunk({ content: words[n++] }); return; }
      clearInterval(t);
      chunk({}, "stop");
      res.end("data: [DONE]\n\n");
    }, 10);
    return;
  }
  if (toolMsgs.length === 0) {
    const call = marked ?? { name: "search_horses", args: { name: "Sample Dusty Echo" } };
    chunk({ role: "assistant", tool_calls: [{ index: 0, id: "call_1", type: "function", function: { name: call.name, arguments: JSON.stringify(call.args) } }] });
    chunk({}, "tool_calls");
    res.end("data: [DONE]\n\n");
    return;
  }
  let src = 1;
  try { src = JSON.parse(toolMsgs[0].content)[0]?.source ?? 1; } catch { /* keep 1 */ }
  const words = (wantsSpanish(body) ? spanish(src) : `SAMPLE DUSTY ECHO is a **Quarter Horse** foaled in 2016 [${src}]. Its sire is SAMPLE HIGH GROVE and its dam is SAMPLE PRAIRIE HOLLOW [${src}].\n\n<<follow-ups>> Who are the grandparents? | Does it have foals on record?`).split(/(?<= )/);
  let i = 0;
  const timer = setInterval(() => {
    if (i < words.length) { chunk({ content: words[i++] }); return; }
    clearInterval(timer);
    chunk({}, "stop");
    res.end("data: [DONE]\n\n");
  }, 15);
}

const handler = (req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    let body;
    try { body = raw ? JSON.parse(raw) : {}; } catch { return json(res, 400, { message: "bad json" }); }
    const w = weatherRoute(new URL(req.url, "http://127.0.0.1"), `http://127.0.0.1:${process.env.MOCK_SERVICES_PORT ?? 4010}`);
    if (w) return json(res, w[0], w[1]);
    // Learn: sample RSS/Atom/podcast feeds for the News tests (the app is started with LEARN_FEEDS_ALLOW_LOCAL=1).
    const feed = /^\/feeds\/(rss|atom|podcast)\.xml(\?.*)?$/.exec(req.url);
    if (feed) { res.writeHead(200, { "Content-Type": "application/rss+xml" }); return res.end(readFileSync(new URL(`../tests/fixtures/feeds/${feed[1]}.xml`, import.meta.url))); }
    if (req.url.startsWith("/rest/v1/rpc/")) {
      if (body.p_key !== "test-lookup-key") return json(res, 403, { message: "not allowed" });
      const w4 = wave4Registry(req.url.split("/").pop(), body); // wave 4 stand-ins answer first (sample pedigrees for mating plans)
      if (w4) return json(res, w4.code, w4.body);
      if (req.url.endsWith("horsegpt_horse_search")) {
        if (/thunder|guns|dusty echo/i.test(body.p_q)) return json(res, 200, [HORSE]);
        if (/copper reed/i.test(body.p_q)) return json(res, 200, [{ ...HORSE, name: "SAMPLE COPPER REED" }]); // the same record under the horse tests' own name
        if (/brisk arrow|acres/i.test(body.p_q)) return json(res, 200, [ACRES]);
        return json(res, 200, (CTX.hits[normName(body.p_q)] ?? []).map((h) => ({ source_url: null, breed: "QUARTER HORSE", sex: null, color: null, ...h })));
      }
      if (req.url.endsWith("horsegpt_horse_pedigree")) {
        if (body.p_horse_id === "39616") return json(res, 200, PEDIGREE);
        if (body.p_horse_id === "5447175") return json(res, 200, ACRES_PED);
        const parent = PED_FOR.get(body.p_horse_id);
        const sire = parent && parent === normName("SAMPLE EMBER CREEK");
        return json(res, 200, sire ? [{ gen: "1", path: "S", ancestor_name: "SAMPLE EMBER CREEK", ancestor_breed: "QUARTER HORSE", ancestor_color: "GRAY", ancestor_foaled: CTX.ancestorYears[parent], ancestor_sex: null }] : []);
      }
      if (req.url.endsWith("horsegpt_horse_offspring")) {
        if (/sample brisk arrow/i.test(body.p_parent_name)) return json(res, 200, ACRES_FOALS);
        if (/sample high grove/i.test(body.p_parent_name)) return json(res, 200, [{ horse_id: "39616", name: HORSE.name, breed: HORSE.breed, foaled: "2016", parent: "S" }]);
        return json(res, 200, (CTX.foals[normName(body.p_parent_name)] ?? []).map((f) => ({ ...f, breed: "QUARTER HORSE", parent: "S" })));
      }
      if (req.url.endsWith("horsegpt_business_search")) {
        const q = String(body.p_q ?? "").toLowerCase();
        const hits = BUSINESSES.filter((b) => (!q || b.name.toLowerCase().includes(q) || (b.city ?? "").toLowerCase() === q)
          && (!body.p_state || b.state === body.p_state) && (!body.p_kind || b.page_kind === body.p_kind)
          && (!body.p_discipline || b.disciplines.includes(body.p_discipline)) && (!body.p_type || b.main_type === body.p_type)
          && (!body.p_service || b.services.includes(body.p_service)) && (!body.p_open_only || !b.closed));
        if (body.p_sort === "rating") hits.sort((a, b) => (b.google_rating ?? 0) - (a.google_rating ?? 0));
        if (typeof body.p_lat === "number" && typeof body.p_lng === "number") {
          const here = { lat: body.p_lat, lng: body.p_lng };
          const near = hits.map((b) => ({ ...b, distance_km: kmBetween(here, b) })).filter((b) => b.distance_km <= (body.p_radius_km ?? 160))
            .sort((a, b) => a.distance_km - b.distance_km);
          return json(res, 200, near.map((b) => ({ ...b, total: near.length })));
        }
        return json(res, 200, hits.map((b) => ({ ...b, total: hits.length })));
      }
      if (req.url.endsWith("horsegpt_business_map")) {
        const pts = BUSINESSES.filter((b) => b.lat >= body.p_south && b.lat <= body.p_north && b.lng >= body.p_west && b.lng <= body.p_east
          && (!body.p_state || b.state === body.p_state) && (!body.p_kind || b.page_kind === body.p_kind));
        return json(res, 200, pts.map(({ listing_id, slug, name, page_kind, city, state, google_rating, closed, main_type, lat, lng, geo_precision }) =>
          ({ listing_id, slug, name, page_kind, city, state, google_rating, closed, main_type, lat, lng, geo_precision, total: pts.length })));
      }
      if (req.url.endsWith("horsegpt_business_get")) {
        return json(res, 200, BUSINESSES.filter((b) => b.slug === body.p_slug || b.listing_id === body.p_slug));
      }
      if (req.url.endsWith("horsegpt_business_facets")) {
        return json(res, 200, [{ facet: "state", value: "TX", n: 2 }, { facet: "kind", value: "farm", n: 1 },
          { facet: "discipline", value: "Barrel racing", n: 1 }, { facet: "service", value: "Boarding", n: 1 }, { facet: "service", value: "Lessons", n: 1 },
          { facet: "total", value: "shown", n: BUSINESSES.length }, { facet: "total", value: "rated", n: 1 }, { facet: "total", value: "closed", n: 0 }]);
      }
      if (req.url.endsWith("horsegpt_business_phone_match")) {
        const digits = String(body.p_phone ?? "").replace(/\D/g, "").slice(-10);
        return json(res, 200, [{ matched: body.p_listing === "mock-1" && digits === "5551234567", numbers_on_file: 1 }]);
      }
      const rr = resultsRead(req.url.slice("/rest/v1/rpc/".length), body);
      if (rr) return json(res, 200, rr);
      return json(res, 404, {});
    }
    if (req.url === "/v1/chat/completions" && JSON.stringify(body.messages ?? []).includes("This is an event flyer")) {
      return setTimeout(() => json(res, 200, { id: "mock", object: "chat.completion", created: 0, model: body.model, usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(FLYER) } }] }), 300);
    }
    // Money's receipt reader: one fixed receipt, whatever photo is sent.
    if (req.url === "/v1/chat/completions" && JSON.stringify(body.messages ?? []).includes("You read one receipt or bill")) {
      const receipt = { vendor: "Sample Feed Store", date: "2026-01-15", total: 84.5, category: "feed", items: ["grain"], unsure: [] };
      return setTimeout(() => json(res, 200, { id: "mock", object: "chat.completion", created: 0, model: body.model, usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(receipt) } }] }), 300);
    }
    // StableCover's policy page reader: one fixed page, with a kind Admin doesn't offer and one field it isn't sure of.
    if (req.url === "/v1/chat/completions" && JSON.stringify(body.messages ?? []).includes("You read the declarations page")) {
      const page = { company: "Sample Mutual", number: "SM-1001", agent: null, phone: "(555) 010-2000", starts: "2026-01-01", ends: "2027-12-31", covers: 25000, deductible: 250, premium: 900, kind: "spaceship", unsure: ["premium"] };
      return setTimeout(() => json(res, 200, { id: "mock", object: "chat.completion", created: 0, model: body.model, usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(page) } }] }), 300);
    }
    const visionKind = req.url === "/v1/chat/completions" && /\[HorseGPT vision task: (\w+)\]/.exec(JSON.stringify(body.messages ?? []))?.[1];
    if (visionKind && VISION[visionKind]) {
      return setTimeout(() => json(res, 200, { id: "mock", object: "chat.completion", created: 0, model: body.model, usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(VISION[visionKind]) } }] }), 300);
    }
    if (req.url === "/v1/chat/completions" && JSON.stringify(body.messages ?? []).includes("You read horse papers")) {
      const read = fileReadFor(body.messages);
      return setTimeout(() => json(res, 200, { id: "mock", object: "chat.completion", created: 0, model: body.model, usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(read) } }] }), 400);
    }
    if (req.url === "/v1/chat/completions" && body.stream) return streamReply(res, body);
    if (req.url === "/v1/chat/completions") {
      const msgs = body.messages ?? [];
      const toolMsgs = msgs.filter((m) => m.role === "tool");
      const base = { id: "mock", object: "chat.completion", created: 0, model: body.model, usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } };
      // "MOCKTOOL name {json}" works here too (the Ask AI panel asks for one JSON reply, not a stream).
      const marked = markedTool(body);
      if (toolMsgs.length === 0) {
        const call = marked ?? { name: "search_horses", args: { name: "Sample Dusty Echo" } };
        return json(res, 200, { ...base, choices: [{ index: 0, finish_reason: "tool_calls", message: { role: "assistant", content: null,
          tool_calls: [{ id: "call_1", type: "function", function: { name: call.name, arguments: JSON.stringify(call.args) } }] } }] });
      }
      if (marked) {
        return json(res, 200, { ...base, choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant",
          content: `Mock reply after ${marked.name}: ${String(toolMsgs[toolMsgs.length - 1].content).slice(0, 200)}` } }] });
      }
      let src = 1;
      try { src = JSON.parse(toolMsgs[0].content)[0]?.source ?? 1; } catch { /* keep 1 */ }
      return json(res, 200, { ...base, choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant",
        content: wantsSpanish(body) ? spanish(src) : `SAMPLE DUSTY ECHO is a Quarter Horse foaled in 2016 [${src}].` } }] });
    }
    json(res, 404, { error: "unknown mock route" });
  });
};
http.createServer(handler).listen(Number(process.env.MOCK_SERVICES_PORT ?? 4010), () => console.log(`mock services on :${process.env.MOCK_SERVICES_PORT ?? 4010}`));

// GitHub click-through checks: the test-only fake AI account needs an https address (the database refuses plain http),
// so the same answers are also served over https with a throwaway certificate made in CI (Kinnon, Dec 19: yes).
if (process.env.MOCK_TLS_CERT && process.env.MOCK_TLS_KEY) {
  const tls = { cert: readFileSync(process.env.MOCK_TLS_CERT), key: readFileSync(process.env.MOCK_TLS_KEY) };
  const port = Number(process.env.MOCK_TLS_PORT ?? 4443);
  https.createServer(tls, handler).listen(port, () => console.log(`mock services (https) on :${port}`));
}
